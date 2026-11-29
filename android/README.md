# Creative Dimensions for Android

The Android storefront renders its UI with Kotlin and Jetpack Compose. The launcher opens the app directly. The Home and Shop screens read the existing production catalog over HTTPS, with a local copy of the last successful response for offline browsing. The product screen supports photos, colours, priced options and name personalization. The app stores its cart on the device. Long-press the launcher icon for Shop and Cart.

## Build and verify

Use JDK 17 and Android SDK 36. Open this directory in Android Studio, or run `./gradlew :app:assembleDebug :app:lintDebug` (`gradlew.bat` on Windows). The package is `com.creativedimensionslb.shop` and targets API 36.

For an owner update, sign the release APK with the existing owner beta key outside the repository so it installs over previous builds. For Play, prepare an Android App Bundle with `./gradlew :app:bundleRelease` and the Play upload key. A Play-signed build may require uninstalling the separately signed owner APK before installation.

## Storefront parity

- Connect native sign-in, signup and recovery to the existing shop account on a test backend. Verify customer isolation, session storage and token refresh before enabling authenticated screens.
- Implement the existing server-priced checkout and promo flows with idempotent order submission, then add order history, invoices, addresses, favourites, reviews, and native custom quote and upload workflows. Verify shared backend security hardening before sending customer data from the app.
- Test the full shopping journey on real devices before distributing to the owner's 14-person Play closed test. The current owner build is for browsing and local cart testing. Account, checkout and custom requests have yet to be implemented in Android.
