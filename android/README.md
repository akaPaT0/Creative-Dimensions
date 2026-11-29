# Creative Dimensions for Android

The first beta opens the production mobile storefront in the user's browser through a Trusted Web Activity. It preserves the website's UI, business logic, and accounts. On browsers that support the integration, the browser can reuse its own session, cart and other site data. The app never reads that data. Long-press the launcher icon for Shop, Cart, and Custom quote.

Use JDK 17 and Android SDK 36. From this folder, run `./gradlew :app:assembleDebug :app:lintDebug` (`gradlew.bat` on Windows). Android Studio can open this folder directly. For a Play submission, run `./gradlew :app:bundleRelease` and sign the bundle with the Play upload key outside the repository.

## Full-screen verification

The canonical origin is `https://www.creativedimensionslb.com` and the app ID is `com.creativedimensionslb.shop`. Until the website serves its Digital Asset Links statement, the browser will show its toolbar. For Play-distributed builds, publish the Google Play **app signing certificate** SHA-256 fingerprint at `/.well-known/assetlinks.json` on that exact origin. For a separately signed owner APK, add that build's verified certificate fingerprint only while it needs full-screen access. Use the following format and replace the placeholder before deployment.

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.creativedimensionslb.shop",
      "sha256_cert_fingerprints": ["REPLACE_WITH_VERIFIED_CERTIFICATE_FINGERPRINT"]
    }
  }
]
```

Serve the file over HTTPS with a 200 response, `application/json`, and no redirect. Verify the signed build on Android. The owner APK and the Play build use different signing keys unless explicitly configured otherwise. Uninstall the owner APK before installing a Play build signed by a different key. The website's account and browser data are managed by the browser.

## Closed-test acceptance

- Check browsing, search, products, personalization, and cart persistence across launcher entry points and normal browser use.
- On staging or with dedicated test accounts, check sign-in, logout, registration and recovery, delivery details, discount codes, order retry and history, and invoice access. Test with two accounts and a dropped connection on submission.
- Check file selection and cancellation, attachment sharing, contact links, and invoice download/printing. Use synthetic customer details and approved test files.
- Verify the shared backend hardening release and Play privacy, Data safety and account deletion requirements before distributing to external testers. Use internal testing first, then the owner's planned 14-person closed test. The first beta is browser-backed. New native screens can be added to the Android project as their shared API and session flows are ready.
