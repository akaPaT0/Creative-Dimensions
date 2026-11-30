# Worklog

## 2026-11-30 - Reach twelve testers on the Alpha email list

- Added both new Google-account addresses Patrick supplied to the existing `Creative Dimensions Alpha` list. Confirmed both entries before saving and verified Play Console shows 12 users on the attached list. The join link was still disabled pending publication.

## 2026-11-30 - Native sign-in, checkout and order history (Beta 0.5.0)

- After the security rollout went live (server checkout RPC, rate limits, private customer files), the app now uses the same account and APIs as the website. `Account.kt` signs in with Supabase Auth email/password (the site's public publishable key), keeps the session encrypted with an Android Keystore AES-GCM key, refreshes tokens, and calls `/api/addresses`, `/api/orders` (with a per-checkout `Idempotency-Key`) and `/api/promocodes` with a Bearer token. Cart lines are sent in the website's `customization` shape (colour slot, option, personalization); the server recalculates prices and promo.
- `AccountUi.kt`: sign-in / create account sheet (email confirmation required by the project), checkout sheet with saved address picker, add/edit address, promo code, totals and an order-placed screen, My orders list, order detail with progress, items, totals, delivery and updates, and saved addresses. Signed-out checkout offers sign-in or the old WhatsApp handoff. Account tab shows the signed-in email, orders, addresses, sign out and a deletion request (email to support).
- Verified on the API 36 emulator: signed-out account, sign-in sheet, a wrong-password attempt against live Supabase Auth (clear error), signed-out checkout and sign-in prompts, no crashes. Not tested: signed-in flows (addresses, placing an order, order list), because that needs a real account and a real order would notify Telegram. Forgot password opens the website, since its reset endpoint requires Turnstile.

## 2026-11-30 - Attach the first ten Alpha testers

- Patrick supplied ten Google-account addresses for the initial closed test. Created `Creative Dimensions Alpha` and saved it on the Alpha track. Play Console showed the selected list with ten entries and the opt-in link disabled pending publication. Tester addresses remain in Play Console. No review was submitted and no invitations were sent.

## 2026-11-29 - Stage Creative Dimensions for Google Play closed testing

- Patrick requested Play Console setup with the 0.4.0 signed bundle and supplied store assets, then asked to add tester emails later. Created the free English app, verified package availability, applied the listing text and eight graphics, and saved the Shopping category, House & home tag, public contacts and policy forms. IARC generated Everyone and PEGI 3. The graphics declaration follows Patrick's confirmation.
- Play Console accepted the AAB, version code 4 and target SDK 36. Configured Lebanon on Closed testing – Alpha and verified that `0.4.0 (4)` appears in Publishing overview under changes not submitted for review. Left Chrome on the Alpha Testers tab.
- Next: add the tester list, add the Android disclosure to the linked privacy policy, and send for review. The tester eligibility period has not started.

## 2026-11-29 - Prepare the Google Play closed test

- Patrick chose to start the Play closed test before building sign-in, so the 14-day, 12-tester requirement for new personal accounts runs in parallel. Created a separate Play upload key (PKCS12, password DPAPI-encrypted, under `%LOCALAPPDATA%\CreativeDimensions\AndroidSigning\PlayUpload`, outside the repo) and signed `app-release.aab` (0.4.0-beta, version code 4, 8.2 MB). Certificate SHA-256 `B4:E0:9A:53:45:5D:99:85:01:8F:30:5B:19:72:D5:BC:E0:96:0C:0B:58:BE:9F:EE:90:5E:56:89:3E:C8:64:C0`.
- Store assets and setup notes are in the owner's local `CD App/Play Store upload/` folder: six captioned 1080x2160 screenshots from the API 36 emulator (demo status bar), a 512 px icon upscaled from `app/icon.png`, a 1024x500 feature graphic, listing copy, data safety answers (no data collected in this build), content rating and target audience guidance, and closed-test steps.
- Made the scrolled top bar fully opaque. Nothing was uploaded to Play; the owner does the Play Console steps. The live privacy policy does not mention the app yet; a suggested paragraph is in the setup notes and the site was not changed.

## 2026-11-29 - Redesign the Android app around the website's UI (Beta 0.4.0)

- Patrick said the native app looked generic and asked for the website's design, adapted as a proper app rather than copied page by page. Rebuilt the Compose UI from the site's Tailwind sources: Geist, Ubuntu (logo) and Anton (seasonal word) fonts bundled under `res/font`; the site's colours, cards, pills, buttons, twinkling background, hero, Christmas/Berbara seasonal drop with the overlapping lineup, Featured, Explore Collections, custom-order band and social cards.
- App structure replaces the web navbar and footer: bottom tabs (Home, Shop, Custom, Cart, Account), back bar with scroll title on pushed pages, sticky price and Add to cart bar on product pages, pull to refresh, haptics, product gallery pager with full-screen lightbox, colour swatches/options/name field like the site, local favourites, category pages, About and Contact screens, and the custom request sheet. New files: `App.kt`, `Theme.kt`, `Icons.kt`, `Chrome.kt`, `Cards.kt`, `Home.kt`, `Shop.kt`, `ProductPage.kt`, `Pages.kt`; removed `ShopScreen.kt`, `CuratedHome.kt`, `QuoteScreen.kt`.
- Photos are no longer packed into the APK. The app maps each photo through `catalog/static-image-variants.json` to the same resized `/catalog-variants/` WebP the website serves, caches it on disk (Coil, 250 MB) and prefetches all card photos after the catalog loads. APK is 8.6 MB.
- Checkout opens a sheet that sends the cart as a WhatsApp order message; sign-in shows a sheet explaining it arrives in the next beta. Neither writes to the backend.
- Verified on the API 36 emulator with the signed owner build installed over 0.3.0 and after clearing app data: home, seasonal drop, Featured, collections, shop grid, filters, product page, add to cart, cart totals, checkout sheet, custom request sheet and account screen. Found and fixed a launch crash when the photo manifest was missing from the package. No WhatsApp message was sent and nothing was uploaded to Play. Not yet tested on a physical phone.

## 2026-11-29 - Restore curated mobile storefront details and image loading

- Patrick reported blank photos, missing skeletons, and an incomplete translation of the mobile storefront. Added `CuratedHome.kt`, `StorefrontImages.kt`, and `QuoteScreen.kt`; updated catalog filters, product pictures, and the storefront theme.
- Verified that the signed 0.3.0 APK packages 320 resized image files, covers all 162 live photo URLs, and updates in place. Android build, bundle generation and lint passed. API 36 emulator checks opened both seasonal collections, rendered catalog/detail photos with airplane mode enabled after the catalog was cached, and reached the native quote form. No WhatsApp quote was submitted.
- Remaining: complete native sign-in, checkout, orders, reviews, and secure quote attachments before external closed testing.

## 2026-11-29 - Replace the browser launcher with native Android

- Patrick tested 0.1.0 and requested the native experience originally intended. Beta 0.2.0 replaces the launch activity with `NativeShopActivity.kt`, `ShopScreen.kt`, and `ShopData.kt`. The native activity uses its own task so an open browser tab from 0.1.0 cannot become the launcher destination after upgrade.
- Verified the release APK and bundle build, Android lint, signature, and in-place upgrade on API 36. The Android activity opened directly, loaded 67 products and site photos, filtered by search, required a personalization name, and added the personalized product with its correct subtotal. Native sign-in and commerce writes still need implementation and staging checks.

## 2026-11-29 - Build the first Android owner beta

- Patrick asked for the existing mobile UI, accounts and shop functions in an Android app, with owner testing followed by a 14-person closed beta. Added `android/`, including the Gradle project, storefront activity, browser integration, launcher shortcuts and release instructions.
- Built the debug APK, release APK and unsigned bundle, ran Android lint and signed the owner APK with a local key. On the API 36 emulator, opened the live home page, loaded a product, added it to the cart, verified cart totals and reopened the sign-in screen. Android registered all three shortcuts.
- Used an isolated Windows worktree from `origin/main` after the Ubuntu SSH connection timed out. Next checks are real-phone acceptance, authenticated flows on staging, Digital Asset Links, and Play Console setup. The beta has not been uploaded to Play.

## 2026-11-25 - New social share image

- Owner supplied a new 1200x630 share image (bust, car, hermit crab keychain, QR stand; "Designed with taste. Printed with precision."). Saved it as `public/og-image-2026.jpg` (89 KB JPEG) and pointed `DEFAULT_OG_IMAGE` at it, so the home page, shop, `/review` and `/reviews` share it. Product pages keep their own photos. New file name so WhatsApp and Facebook don't reuse cached previews; old `og-image.jpg` kept for existing links.

## 2026-11-25 - Auto-scrolling reviews carousel on the homepage

- Owner wanted the homepage reviews as one horizontal row that scrolls by itself, with slimmer cards. Added `ReviewsCarousel` (loops seamlessly only when the cards overflow; pauses on hover, touch, swipe, wheel and keyboard focus, resumes 2.5 s later; still for reduced motion) and a `CompactReviewCard` with three lines of text. `/reviews` keeps the full grid cards. Shows up to 12 latest approved reviews.
- Previewed locally with five sample reviews that were never committed or written to the database. Desktop and 375 px checks passed with no page overflow; focused lint passed.
- Live review flow checked the same day: `/review` validation, Turnstile and 11 rejected API requests passed. One real end-to-end submission still needs the owner (CAPTCHA). One pending review from 2026-11-11 is awaiting approval.

## 2026-11-24 - Backfill and serve existing catalog photo sizes

- Owner approved publishing the missing preconverted sizes. Verified 260 generated WebPs for 142 photos and reused 388 existing variants to cover all four sizes for 162 photos.
- Added the static asset manifest and files, routed storefront and product SEO images to the shop CDN, and added immutable cache headers. No database or storage changes. Future uploads still use the on-demand fallback.
- Local webpack production build, focused lint, 12 existing tests, all 67 product pages, four storefront routes, the image sitemap, and representative WebP responses passed. The Windows Turbopack build did not resolve the existing custom loader during prerendering.

## 2026-11-14 - Christmas and Berbara tabs on the homepage

- Replaced the single Halloween drop with themed season presets and a tab switcher. Christmas theme is gold to red; long lineup names wrap. Date tests, typecheck, production build and desktop/phone browser checks passed; released via PR #4.

## 2026-11-14 - Add name personalisation and price options

- Owner needed name fields for custom Christmas ornaments and priced options (melting snowman: single vs set). Built both on `claude/product-personalization` from main 83a33c7. Added the two `products` columns in production with owner approval and verified existing rows unchanged by fingerprint. Local browser checks and tests passed; no real order placed. Not committed or deployed.

## 2026-11-14 - Christmas category and 33-product batch

- Owner requested direct imagegen cutouts composited onto the saved `2.png` background, then production publication. Added 18 listings from chat and all 15 from the supplied catalogue, retaining requested prices and explicit set pricing. Spiral trees ($8) and tall gnomes ($7) each have three image-linked green/red/white choices. Sculpted deer is white only ($6.50); the $6 tree clicker has a matching exploded illustration.
- Added Christmas category/product routes, shop filter, footer/admin entries, SEO labels and sitemap. Public rows/assets/hashes: `catalog/christmas-2026.json`; insert-only publisher and storefront verifier: `scripts/publish-christmas.mjs`, `scripts/verify-christmas.mjs`. Local sources, generated cutouts, editable OpenRaster layers, prompts and QA reports remain in the original checkout's `product-drafts/christmas-batch-2026/`.
- Integrated the concurrent main personalization release (`27b9ae0`) by rebase, preserving its code and shared notes. Followed the owner handoff: enabled required name fields on eight Christmas listings, removed their name-via-custom-request sentences, and retained photo requests. Targeted patches changed only those descriptions and personalization settings; all other fields/rows were verified unchanged. Added `catalog/christmas-personalization-2026.json` and its targeted configuration script. Ten URL/cart/options tests pass.
- Verified all requested prices, unique slugs, colour mappings, lossless WebP exports and unchanged background outside generated alpha. Imagegen rejected the Stitch cutout; its listing uses the unmodified supplied photo. Build/TypeScript and 3 URL tests passed; first 8 deployed routes/prices/canonicals/images passed local HTTP checks. All 33 rows and 38 image hashes were read back, with all 34 old rows unchanged (67 total). Production app commit `0e09e21`, Vercel `dpl_9vYweqvkLwYzVrMELnSbJ3s3TVBi`, is READY on www/apex. All 33 local/live pages, prices, canonicals, colour options, eight name opt-ins, sitemap and 38 image hashes passed; no real order was placed.

## 2026-11-09 - Redesign the admin area and add quick product flags

- Owner asked to flip New / Featured without opening each product, and to bring the admin in line with the redesigned storefront. Added PATCH `/api/admin/products/[id]` and `setProductFlags` in products-db, which update only those two columns on one row (no full-table rewrite), with switches in the product list that save on tap and roll back on error.
- New `AdminShell` (sidebar on desktop, scrolling tabs on phones; sections are URL links, default tab Orders) and shared `app/admin/ui.tsx` styles. Rebuilt Orders (status chips with counts, status badge picker, expandable items/delivery/payment with invoice; the old "Items preview hidden" placeholder now lists items), Products (filters, flag switches), Add product (two columns, photo drop area, sticky save bar), Customers list and detail page, Promo codes and Filaments (list beside form). Deleting promo codes and filaments now asks for confirmation. Removed AdminTabs. Save/load/auth logic is otherwise unchanged.
- Production build, TypeScript and three URL tests passed; admin routes compile and redirect signed-out visitors. The signed-in screens were not visually checked because that needs the owner's login; owner asked to ship without the check.

## 2026-11-09 - Add a Halloween drop scene to the home page

- Owner asked to feature the Halloween drop on the home page instead of the three hero product photos. A first card-style version was rejected as generic. Shipped a full-width scene: a large HALLOWEEN word with five drop pieces lined up in front on one dark stage (the product photos share the same background), name and price labels, a flickering lantern glow and one Shop the Halloween drop button. It sits directly under the custom-work hero, which stays first with a larger headline, per owner agreement that custom work should lead and Halloween season has passed.
- Config is `app/lib/home-event.ts` (word, copy, featured slugs, `enabled`). Setting `enabled: false` restores the previous hero with the product collage. Component is `app/components/HeroEventDrop.tsx` (server component, Anton display font). Home SEO metadata and JSON-LD are unchanged.
- Production build, TypeScript and three URL tests passed; checked at 375px, 800px and 1440px in a local browser with no console errors.

## 2026-11-09 - Improve the coffin lantern product layers

- Owner reported low resolution in the lantern layers. Rebuilt three individual unlit front views from the more detailed second source photograph using directly traced masks and mild photographic sharpening. Kept original source RGB in editable layers and the exact original 2.png background; no AI reconstruction. Retained the four lit/comparison images as additional views.
- Uploaded three immutable, lossless WebP assets and updated only HA008 images/variant links, with an optimistic old-gallery condition. Verified pixel equality, centered bounds, upload hashes, seven image links, three $11 choices and every other catalog field/product unchanged. Original artwork, script and receipt are under product-drafts/halloween-coffin-lantern/ in the original checkout. Added the public gallery override manifest and updated storefront verification to include it. Collection now has 25 images. Final live readback follows cache refresh/deployment.

## 2026-11-09 - Publish the prepared Halloween product batch

- Owner requested all prepared products in production and proposed Halloween as the category. Added category, product and metadata routes using the shared storefront components, plus Halloween in the shop tabs, footer, admin category choices and sitemap. Kept unfinished Google work separate by starting codex/halloween-release from main 8c94b4e.
- Prepared the public catalog manifest and scripts/publish-halloween.mjs. Converted all 22 approved original-photo-v2 exports to lossless WebP and verified pixel equality and upload hashes. Backed up the catalog locally, atomically inserted HA001–HA008 and verified readback: eight listings, three coffin choices at $11 each, correct other prices/colours, 34 total products and all 26 prior rows unchanged.
- Production build/TypeScript, three existing URL tests and image-linked variant/cart mapping checks passed. Local HTTP checks passed for all eight product pages, category, canonical URLs, prices, gallery references, lantern options, refreshed sitemap, existing pages and Next image optimization. Focused lint passed for new files and clean touched files. Existing any-type violations remain in ShopCatalogClient and AdminProductForm; lint with that existing rule disabled reports two existing warnings. No auth, checkout or schema changes. Git-based deployment and live readback are the remaining release steps at this entry.
- Released code f2c1e35 to main. Vercel deployment dpl_HGs5MPzyWUnZv8hhx4kaUCH7uj7G is READY on www/apex. The same full storefront HTTP audit passed against production, including all eight products and their prices, category, canonicals, galleries, lantern options, sitemap, existing pages and optimized image delivery. Google /auth/google is 404. Original draft statuses were changed to published and now include production SKU, image URLs, product links and deployment evidence.

## 2026-11-09 - Redirect successful sign-in to the account

- Owner reported staying on the sign-in landing page after the form closed. Added auth-state navigation to `/user` in the standalone sign-in and sign-up pages. Applied the same two-file fix to the localhost:3002 checkout.
- TypeScript, focused ESLint and route-component checks passed for authenticated, signed-out, loading and manual-close cases. Local browser automation is disabled in Work settings, so a real interactive login was not exercised for this change.

## 2026-11-09 - Verify the production password reset release

- Owner requested a commit and production push for shop password recovery, with Google sign-in kept on a branch. Main contains release commit `23a4e7a`. Git deployment `dpl_2cC8FETkFDLdjQ3JUf5ygPgNVNe6` was READY on www and apex when checked. Production sender and Turnstile variables are configured.
- Production build, focused lint and three existing product URL tests passed. A disposable Supabase account confirmed password update, sign-in with the new password, and rejection of token reuse. The fixture was deleted. The staged endpoint rejected missing bot verification. The live form completed Turnstile, and Resend reported delivery from support@creativedimensionslb.com with the canonical reset link. Live /auth/google returned 404. The deployment error-log query returned no entries.
- The original checkout is on `codex/creative-dimensions-google-sign-in`. Its unfinished auth/session and admin changes are separate from the production release.

## 2026-11-08 - Release shop password recovery separately

- Owner requested committing and pushing the branded password reset, with Google sign-in excluded from production. Based the release on the latest main in codex/shop-password-reset and preserved existing sign-in, signup, and account sessions. Moved the original checkout with its pending work to codex/creative-dimensions-google-sign-in.
- Updated the sign-in modal, reset page, recovery API routes, and password and bot checks. Configured the domain-restricted Resend key and shop Turnstile widget for Vercel production. The recovery route validates the one-time token when saving the new password and keeps the temporary session server-side.

## 2026-10-28 - Product indexing repair

- Request: investigate poor product indexing, then perform the necessary fixes.
- Audit: signed-in Search Console domain report (Oct 23) lists 5 indexed / 36 excluded URLs. Indexed pages are Home, Shop, About, Contact and Shotgun Shell lighter cover. Main backlog: 32 discovered/unindexed. Both sitemap submissions report Success. Live sitemap contains 37 URLs / 26 products; all return 200 with Product schema on product pages, correct canonicals and no observed noindex. Custom quote lacked its own canonical/title. Google live-tested Ghost lighter cover successfully with valid product/merchant/breadcrumb markup; optional `validFrom` warning is not a blocker. Performance July 27-Oct 26: 16 site clicks / 316 site impressions; Shotgun product 43 impressions / 0 clicks.
- Crawl stats (updated Oct 27, last 90 days): 489 requests, 244 ms mean response; host status No problems; 92% responses 200, 2% 404, 99% refresh and less than 1% discovery. Does not establish host reliability as root cause.
- Hosted fix: changed verified Vercel apex redirect from default temporary 307 to explicit 308 to existing www target. Readback and HTTP verified. Initial PATCH of status alone unexpectedly cleared redirect; immediately restored target and status together, then verified. No DNS, project ownership or security changes.
- Code: `app/lib/product-url.ts` centralizes product paths; public home/catalog/category/search links use it; product route pages redirect old slug spellings; RecommendedRow receives actual product categories instead of hardcoding keychains; custom-quote layout adds metadata. Stored slugs/product data remain untouched. Shared context added in PROJECT_STATE.md and DECISIONS.md.
- Checks: production build and TypeScript passed; 3 Node URL regression tests passed; focused ESLint passed for URL helper, metadata, RecommendedRow and custom-quote layout; git diff whitespace check passed. Local built-server HTTP checks confirmed fidget card canonical link, old slug 308 to canonical then 200, accessory recommendations use accessories, quote canonical present. First uncached Node fetch observed a duplicate identical Location header; subsequent curl and fetch checks, including alternate old spellings, returned one correct location and followed to 200.
- Isolation: created branch `codex/product-indexing` from verified production/main `cbc3188` in a managed worktree. Original checkout's unrelated dirty auth/commerce files were preserved. No credentials committed; production env downloaded only to ignored local env file for build.
- Search Console actions: indexing request for www `/shop/keychains` failed twice (including after reload) because reCAPTCHA could not connect. No successful individual indexing submission is claimed. Canonical sitemap resubmission and production deployment/readback still pending at this entry.

### Release and readback

- Published `e2bda8f` to GitHub main; remote SHA verified. Vercel deployment `dpl_6kXE974AFCpdN9Xxgy3pWWpei2kE` is READY, target production, with matching Git SHA and www/apex domain aliases.
- Post-release live HTTP audit: 37/37 sitemap URLs return 200, with matching canonical URLs and no observed noindex or JSON-LD parse failures; all 26 products carry Product markup. Fidget canonical URL now has inbound links from two audited HTML pages (previously none). No orphan product URLs remain within this audited set.
- Production regression checks passed: old fidget slug returns 308 to lowercase hyphenated path; category card uses canonical slug; accessory recommendations point into accessories; custom quote canonical present. Apex domain returns 308 to www while retaining path and query, then 200.
- Search Console displayed “Sitemap submitted successfully” for the canonical www sitemap. Receipt saved locally at `C:/Users/Patrick/.codex/visualizations/2026/10/28/01a18464-647c-7160-ac3f-7398b8d478b1/sitemap-submitted.png`. This is submission confirmation, not an indexing guarantee.
- Remaining: manual Request indexing needs Google's reCAPTCHA service to work; retry important categories/products through Search Console. Monitor index changes after Google recrawls. No background automation was created. Original local checkout remains untouched apart from its earlier audit worklog.
