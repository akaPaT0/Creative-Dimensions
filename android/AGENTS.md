
## App-only discount (20% off in the app)

- The website gives app orders a discount (switch `APP_PROMO` in the website's `app/lib/app-promo.ts`, rules in the root AGENTS.md "App-only discount"). The app must send `X-CD-Client: android/<versionCode>` on `POST /api/orders` (see `placeOrder` in `Account.kt`); without it the order gets no app discount. Only versionCode 32+ gets it.
- Checkout shows it with `checkoutDiscount()` in `Account.kt`, using `/api/app-promo`. It must match the server exactly (percent of items only, rounded to the cent, never the delivery fee, bigger of app discount vs promo code), or the server answers "prices changed". Change both together.
