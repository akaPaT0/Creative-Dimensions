package com.creativedimensionslb.shop;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

public final class StorefrontActivity extends Activity {
    private static final String ORIGIN = "https://www.creativedimensionslb.com";
    private static final int BACKGROUND = Color.rgb(250, 248, 245);
    private static final long BROWSER_CONNECT_TIMEOUT_MS = 1_500;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable browserTimeout = () -> openStore(null);
    private CustomTabsServiceConnection connection;
    private String browserPackage;
    private TextView status;
    private Button retry;
    private boolean opening;
    private Uri destination;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String action = getIntent().getAction();
        String path = switch (action == null ? "" : action) {
            case "com.creativedimensionslb.shop.OPEN_SHOP" -> "/shop";
            case "com.creativedimensionslb.shop.OPEN_CART" -> "/cart";
            case "com.creativedimensionslb.shop.OPEN_QUOTE" -> "/custom-quote";
            default -> "/";
        };
        destination = Uri.parse(ORIGIN + path);
        setContentView(createLaunchView());
        connectToBrowser();
    }

    private View createLaunchView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setPadding(dp(32), dp(32), dp(32), dp(32));
        layout.setBackgroundColor(BACKGROUND);

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.shop_icon);
        icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        layout.addView(icon, new LinearLayout.LayoutParams(dp(88), dp(88)));

        status = new TextView(this);
        status.setGravity(Gravity.CENTER);
        status.setTextSize(17);
        status.setPadding(0, dp(20), 0, dp(12));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        layout.addView(status);

        retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> connectToBrowser());
        layout.addView(retry);
        return layout;
    }

    private void connectToBrowser() {
        disconnectFromBrowser();
        opening = true;
        status.setText(R.string.opening_store);
        retry.setVisibility(View.GONE);
        browserPackage = CustomTabsClient.getPackageName(this, null);
        if (browserPackage == null) {
            openStore(null);
            return;
        }

        CustomTabsServiceConnection candidate = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                if (connection == this && opening) {
                    openStore(client.newSession(null));
                }
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                if (connection == this) {
                    openStore(null);
                }
            }
        };

        if (CustomTabsClient.bindCustomTabsService(this, browserPackage, candidate)) {
            connection = candidate;
            handler.postDelayed(browserTimeout, BROWSER_CONNECT_TIMEOUT_MS);
        } else {
            openStore(null);
        }
    }

    private void openStore(CustomTabsSession session) {
        if (!opening || isFinishing() || isDestroyed()) {
            return;
        }
        opening = false;
        handler.removeCallbacks(browserTimeout);

        if (browserPackage != null) {
            CustomTabColorSchemeParams colors = new CustomTabColorSchemeParams.Builder()
                .setToolbarColor(BACKGROUND)
                .setNavigationBarColor(BACKGROUND)
                .build();
            Intent browserIntent = session == null
                ? new CustomTabsIntent.Builder().setDefaultColorSchemeParams(colors).build()
                    .intent.setData(destination).setPackage(browserPackage)
                : new TrustedWebActivityIntentBuilder(destination)
                    .setDefaultColorSchemeParams(colors).build(session).getIntent();
            if (launch(browserIntent)) {
                return;
            }
        }

        Intent web = new Intent(Intent.ACTION_VIEW, destination).addCategory(Intent.CATEGORY_BROWSABLE);
        if (!launch(web)) {
            status.setText(R.string.browser_unavailable);
            retry.setVisibility(View.VISIBLE);
        }
    }

    private boolean launch(Intent intent) {
        try {
            startActivity(intent);
            finish();
            return true;
        } catch (ActivityNotFoundException | SecurityException ignored) {
            return false;
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void disconnectFromBrowser() {
        if (connection != null) {
            unbindService(connection);
            connection = null;
        }
    }

    @Override
    protected void onDestroy() {
        opening = false;
        handler.removeCallbacks(browserTimeout);
        disconnectFromBrowser();
        super.onDestroy();
    }
}
