package com.creativedimensionslb.shop

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.receiveAsFlow

class NativeShopActivity : ComponentActivity() {
    private var shortcut by mutableStateOf<String?>(null)
    private var shortcutEvent by mutableIntStateOf(0)
    private var authReturn by mutableStateOf<android.net.Uri?>(null)
    private var authEvent by mutableIntStateOf(0)
    private var shopLink by mutableStateOf<ShopLink?>(null)
    private var shopLinkEvent by mutableIntStateOf(0)
    private var foregroundVisit by mutableIntStateOf(0)
    private lateinit var updates: AppUpdates
    private val notificationTargets = Channel<NotificationTarget>(Channel.UNLIMITED)
    private val notificationOpens = notificationTargets.receiveAsFlow()
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        updateNotificationSettings()
    }
    internal var notificationsAllowed by mutableStateOf(false)
        private set
    internal var orderNotificationsEnabled by mutableStateOf(false)
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Analytics.initialize(applicationContext)
        val pushAvailable = Push.initialize(applicationContext)
        updateNotificationSettings()
        updates = AppUpdates(this)
        val dark = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = dark, navigationBarStyle = dark)
        if (savedInstanceState == null) handleIntent(intent)
        val shop = ShopData(applicationContext)
        CatalogPhotos.install()
        val photos = CatalogPhotos(assets)
        setContent {
            CreativeShop(shop, photos, shortcut, shortcutEvent, authReturn, authEvent, shopLink, shopLinkEvent,
                foregroundVisit, notificationOpens, pushAvailable,
                onUpdate = { updates.openUpdate() })
        }
    }

    override fun onStart() {
        super.onStart()
        Analytics.foreground()
        foregroundVisit++
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) Analytics.background()
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) Analytics.activity()
        return super.dispatchTouchEvent(event)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) Analytics.activity()
        return super.dispatchKeyEvent(event)
    }

    override fun onResume() {
        super.onResume()
        updates.onResume()
        updateNotificationSettings()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent) {
        NotificationTarget.fromIntent(intent)?.let {
            notificationTargets.trySend(it)
            return
        }
        handleShortcut(intent)
        handleAuthReturn(intent)
        if (intent.action == Intent.ACTION_VIEW) {
            val link = intent.data?.let { runCatching { ShopLink.from(it) }.getOrNull() } ?: return
            Analytics.openLink(link)
            shopLink = link
            shopLinkEvent++
        }
    }

    private fun updateNotificationSettings() {
        notificationsAllowed = Push.allowed(this)
        orderNotificationsEnabled = Push.ordersEnabled(this)
    }

    internal fun manageNotifications(orderChannel: Boolean = false) {
        val prefs = getSharedPreferences("shop_push_permission", MODE_PRIVATE)
        if (Build.VERSION.SDK_INT >= 33 && !Push.allowed(this) &&
            (!prefs.getBoolean("requested", false) || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            prefs.edit().putBoolean("requested", true).apply()
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        val channel = orderChannel && Push.allowed(this)
        val settings = Intent(if (channel) Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS else Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        if (channel) settings.putExtra(Settings.EXTRA_CHANNEL_ID, ORDER_CHANNEL)
        runCatching { startActivity(settings) }
    }

    private fun handleAuthReturn(intent: Intent) {
        val data = intent.data ?: return
        if (intent.action == Intent.ACTION_VIEW && data.toString().startsWith(GOOGLE_RETURN)) { authReturn = data; authEvent++ }
    }

    private fun handleShortcut(intent: Intent) {
        shortcut = when (intent.action) {
            "com.creativedimensionslb.shop.OPEN_CART" -> "Cart"
            "com.creativedimensionslb.shop.OPEN_SHOP" -> "Shop"
            "com.creativedimensionslb.shop.OPEN_QUOTE" -> "Quote"
            else -> null
        }
        if (shortcut != null) shortcutEvent++
    }
}
