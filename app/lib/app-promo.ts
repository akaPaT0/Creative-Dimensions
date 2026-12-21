// "20% off every order in the Android app" promotion. See AGENTS.md "App-only discount".
//
// ON/OFF SWITCH: `enabled`. While it is false nothing changes anywhere: the website
// banner stays hidden and checkout prices are exactly as before. The owner turns it on
// only once the app is live on Google Play and app build 32+ (which shows the discount
// at checkout) is out. Turning it on is a code change + deploy, on purpose.
//
// The discount is decided on the SERVER in app/api/orders/route.ts, never in the
// browser, so the website can't give itself the app price. The app proves it is the
// app with the `X-CD-Client: android/<versionCode>` header (sent by build 32+). This
// is a light check, not a lock: someone technical could copy the header. Accepted by
// the owner for a small shop; Play Integrity would be the strong version.

export const APP_PROMO = {
  enabled: true, // turned on Dec 21 2026 (owner said yes once app build 32 was live)
  /** Percent off the items (never the delivery fee). */
  percent: 20,
  /** Saved as the order's promo code so admin, invoices and Telegram show it. */
  code: "APP20",
  /** Lowest app build that knows about the discount (versionCode). */
  minVersionCode: 32,
  playStoreUrl: "https://play.google.com/store/apps/details?id=com.creativedimensionslb.shop",
} as const;

/** The version code from `X-CD-Client: android/<versionCode>`, or 0 if it isn't the app. */
export function appVersionFromHeaders(headers: Headers) {
  const raw = headers.get("x-cd-client")?.trim().toLowerCase() ?? "";
  const match = /^android\/(\d{1,6})$/.exec(raw);
  return match ? Number(match[1]) : 0;
}

export function isAppPromoClient(headers: Headers) {
  return APP_PROMO.enabled && appVersionFromHeaders(headers) >= APP_PROMO.minVersionCode;
}

/** 20% of the items subtotal, rounded to the cent (same rounding as the app). */
export function appPromoDiscountUSD(subtotalUSD: number) {
  return Math.round(subtotalUSD * APP_PROMO.percent) / 100;
}
