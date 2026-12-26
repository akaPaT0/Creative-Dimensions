# Worklog

## 2026-12-26 · Category share cards redone

Branch `claude/share-cards`, released on `main` the same day after the owner's yes. The 8 category cards were rebuilt after the owner rejected the first set: 27 products cut out with Nano Banana 3 in Google Flow, each compared with its website photo, and placed on one dark stage. New file names end in `-2026-12b.jpg`; the 8 earlier, never released pictures were removed. Flow refused two Doctor Doom photos, so that product is not on a card. Featured was then redone the same way at his request, from the same cut-outs (only products marked Featured); its old picture `featured-2026-12.jpg` stays because it is live and already in sent links. The owner said the unlit Marvel lightbox did not look like a lightbox, so Featured and Fanboys now use its lit photo with a glow. Rules are in `AGENTS.md`, sources in `catalog/share-cards/`.

## 2026-12-26 · Newest first in New Arrivals and Featured

Branch `claude/newest-first`. Sorted the homepage Featured row, Signature Prints, the New Arrivals tab and `/shop/new-arrivals` by date added; `/api/products` now includes `createdAt` for Android build 35. Later the same day, on the owner's reports: "Sort: Featured" puts featured items first, a Featured chip and `/shop#featured`, Admin edits reach the app at once, and the uploaded profile photo wins over Google's. The owner said to make these live once tested. `supabase-product-created-at.sql` was applied to the live database (75 of 75 dated), then the branch was merged to main. The owner still saw the old order in app build 34, which shows products in API order, so `/api/products` now returns them sorted with `featuredFirst`. He then reported unfeatured Christmas products under "Sort: Featured": the menu now has "Sort: Newest" (default) and "Featured only", a real filter. Also at his request: category buttons put a shareable `#category` in the address, and "Browse all" lands with the title visible instead of under the header and app banner. Then, after he saw screenshots: a Share button next to "All Products", a link preview card for Featured (`/shop?filter=featured`), and one clean filter row on phones.

## 2026-12-26: Custom products page

Branch `claude/custom-products-page` adds `/custom`: 46 product photos grouped into 17 pieces, with the order form and WhatsApp on each. Replaces the rejected draft on `claude/custom-print-page`. Also adds a Custom link to the shop menus, a figurine type to the request form, and `/custom` to the sitemap. Uses the shop's dark theme, swipe carousels and category tabs after the owner's phone review. Released with the owner's OK.

## 2026-12-19 · iPhone install banner

- Added `IosInstallBanner` to the root layout: after 2.5 s, iPhone/iPad Safari visitors (not in-app browsers, not already installed) see the two Add to Home Screen steps. Closing it hides it for 30 days. Client-only, so pages stay static and bots are unaffected. Android app untouched. Rule added to AGENTS.md and CLAUDE.md.

## 2026-12-15 · Shop installable on iPhone home screens

- Added an opaque 180 px apple-touch-icon and 192/512 px manifest icons (plus a maskable one) made from the Android launcher art, `appleWebApp` (full screen, black status bar, title "Creative Dimensions"), the dark theme colour, and `id`, `scope` and `description` in the manifest. The old see-through `icon.png` stays as the browser tab icon.
- All static files, no new server work. Proxy matcher already skips `.png` and `.webmanifest`. Android app untouched (it doesn't read the manifest). Added the rule to AGENTS.md and CLAUDE.md.

## 2026-12-14 · Shop pages refresh once a day instead of every minute

- Vercel's free plan warned at 90% of Fluid Active CPU (Dec 11). About 140 shop pages were rebuilt up to once a minute because the cached product list expired after 60 s, so crawler and visitor traffic kept re-running server code.
- Raised the product list cache and the product page revalidate to one day, and the reviews page from one hour to one day. Admin product saves and review moderation already clear the cache, so changes still show right away. Not deployed.
- After review, the cached product list throws on a Supabase error instead of caching an empty list for a day. Added the AI-crawler rule to AGENTS.md and CLAUDE.md. Disallowed SEO tool crawlers (Ahrefs, Semrush, Majestic, Moz) in robots.ts.

## 2026-12-14 · Customer review photos on web and Android

- Requested optional compressed product photos, visible beside approved reviews in the browser and native app. Added the picker and gallery, server WebP processing, authorized moderation previews, and review photo routes. Updated the privacy text and documented staging and rollback.
- Applied supabase-review-photos.sql twice in disposable PostgreSQL. Verified the private bucket policy with a competing broad policy, legacy reviews, and the cleanup queue. Web production build, focused ESLint, all 31 Node tests and a mobile Chrome run against a local Supabase fixture passed. The Chrome and HTTP checks covered upload, removal, moderation, public and admin access, orientation, metadata, limits, failures and text-only reviews.
- Local branches only. Apply the migration in staging and verify live Turnstile, hosted Storage and physical Android devices before an Alpha release.

## 2026-12-02 · Shareable custom order link

- Added `/custom-order` in `next.config.ts` and the one-time quote trigger in `Navbar.tsx`. TypeScript, all 26 Node tests, a clean production build with a local Supabase fixture, and signed-out browser checks passed. Pending release.

## 2026-12-02 · Customer notifications

- Requested the shared notifications contract for website customers and Android. Added `supabase-notifications.sql`, server delivery and validation in `app/lib/notify`, customer/admin API routes, and order and product triggers. The storefront now has a signed-in bell, checkout and account push controls, a dismissible guest sales opt-in, and a push worker. The admin composer adds tests, audience filters, live preview and history. Privacy and first-party analytics cover notification delivery and opens.
- Web Push uses `WEB_PUSH_PUBLIC_KEY`, `NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` and `WEB_PUSH_SUBJECT`. FCM uses server-only `FIREBASE_SERVICE_ACCOUNT` (base64 service-account JSON). Additional setup and audience choices are in PROJECT_STATE.md and DECISIONS.md.
- Verified TypeScript, repository ESLint (15 existing warnings), all 26 Node tests, a clean production build, offline PostgreSQL syntax and local HTTP smoke tests with a mock Supabase service and push credentials absent. Cleaned pre-existing lint errors with type fixes, effect changes and scoped comments for legacy browser/3D effects.
- Review replies have no existing data field or route. SQL remains unapplied. Live provider delivery and Android/iOS device behavior still need verification in an authorized environment.

## 2026-12-02 · First-party analytics collection

- Branch `claude/analytics-collect` from `origin/main`. Added `supabase-analytics.sql` (five `cd_analytics_*` tables, RLS on with no policies, browser roles revoked; `cd_analytics_collect`, `cd_analytics_record_order` and `cd_analytics_purge` for service role only). Not applied to Supabase.
- Added bot logging in `proxy.ts`, the browser tracker, `POST /api/a`, server-side `order_placed` in `/api/orders` (after the response), share codes on `ShareButton`, event wiring (product view/time, options, search, cart, checkout, contact, sign-in/up, outbound) and a privacy paragraph.
- Verified: TypeScript, focused ESLint (remaining errors in CustomRequestModal and ShopCatalogClient predate this branch), 20 Node tests including new `scripts/analytics.test.mjs`, clean `next build`, the migration twice in a disposable WSL PostgreSQL 16 (functions, placeholder upgrade, duplicate order, foreign session, anon/authenticated denied), and a local `next start` with writes off (pages 200, `/api/a` 204/400/403/413, tracker cookies and batches in the browser, no console or CSP errors). Not pushed or deployed.
## 2026-12-02 · Admin analytics dashboard

- Branch `claude/analytics-dashboard` from `origin/main`. Built `/admin/analytics` against the shared `cd_analytics_*` contract while the tracker and migration are built in parallel. Routes read date-bounded rows (paged 1000 at a time, capped at 5k-50k) with the service role and total them on the server; journeys are paginated 25 per page. Suspected-bot sessions are left out of visitor numbers. Charts are plain CSS bars (no new dependency, CSP unchanged). Missing tables return `ready: false` and an empty state instead of an error.
- Typecheck, focused ESLint and `next build` (public Supabase vars, placeholder service key) passed. Unauthenticated API calls return 401 and the page redirects to sign-in. A temporary local page with mocked responses checked every section, the empty state, desktop and phone layouts; it was removed. Not yet checked against real tracked data.

## 2026-12-01 · Content Security Policy and HSTS

- Branch `claude/csp` from `origin/main`. `next.config.ts` now sends a full CSP (default-src 'self'; scripts only from the site, inline Next.js bootstrap and Turnstile; data only to the site, Supabase https/wss and the drei 3D lighting files; images from the site, Supabase/Vercel Blob storage, Google avatars and /links favicons) plus `Strict-Transport-Security: max-age=63072000; includeSubDomains`. 'unsafe-eval' is added only for `next dev`.
- Verified with typecheck, ESLint on the changed file, `next build`, curl headers on key pages, and headless Chrome through a local proxy that collected CSP reports: a canary page proved foreign script, image and fetch are blocked; home, shop, categories, products, cart, checkout, sign-in/up, account, admin, custom quote, customize models, links, review (Turnstile with Cloudflare's public test key) and reviews produced no violations. Not pushed or deployed.

## 2026-11-30 · Self-service account deletion

- Owner approved keeping past orders unlinked when a customer deletes their account (Play requires in-app and web deletion). Branch `claude/account-deletion` from `codex/web-google-sign-in` 4750f39.
- Applied migration `cd_keep_orders_on_account_deletion` (`supabase-account-deletion.sql`): `orders.user_id` nullable with `on delete set null`; `cd_shop_customers` ignores unlinked orders. Readback: set null, nullable, 1 order and 67 products unchanged, anon cannot execute.
- Added `POST /api/account/delete` (Bearer or same-origin cookie, `{confirm:"DELETE"}`, rate limited, refuses the shop admin and logins with Canvas, mailbox or company data), the public `/delete-account` page, links from Privacy and the account Profile tab, and "Deleted account" in admin orders for unlinked orders.
- Build, TypeScript, focused ESLint and all 14 tests passed.
- Staged dpl_4VQVjvWxoeXAfQTQdQZaG1KtHjai; a disposable-account test confirmed deletion of the login and address, token revocation, 400 without confirmation and 401 without auth, with orders unchanged. Codex added the exact callback to Supabase Redirect URLs. Owner approved and the build was promoted to www/apex. Live checks passed (pages, 401s, callback no-store/no-referrer). Owner confirmed a real Google sign-in works on the live site. Rollback target: dpl_5PwMDUo66n2n6rEcM5J4KkyUc4z7.
- Live production runs this local branch; it is not yet merged to GitHub main, so a Git deploy from main would remove Google sign-in, deletion and the security work.

## 2026-11-30 · Add Google sign-in to the website

- Requested the Google option in the web modal on a separate branch while Android development continues. Created `codex/web-google-sign-in` from `24505f4`. Ubuntu SSH timed out, so the branch was developed in a clean Windows worktree.
- Added the Google button to `AuthModal.tsx`, a PKCE return flow under `app/auth/callback` and `app/lib/supabase`, and return-path regression coverage. The existing shop browser client receives the verified OAuth session and sets its normal session cookie.
- Production build, focused ESLint, and all 14 Node tests passed. Chrome verified desktop and mobile forms and the live redirect to Google. HTTP checks confirmed no-store and no-referrer callback headers. A simulated provider verified cancellation, an unsolicited callback, successful session handoff, persistence after reload, and logout.
- Confirmed that Supabase accepts the localhost callback and falls back to the Canvas Site URL for the unlisted production callback. Add the exact shop URL during the web release and test with a real Google account before promotion.

## 2026-11-29 · Production rollout stopped at backup gate

- Approved steps 1–6 with rollback compatibility, a recoverable database and policy baseline, and synthetic testing isolated from customers and analytics. Current www and apex both resolve to the expected old deployment. Supabase connector readback confirmed PostgreSQL 17 and the Free plan. Canvas project and asset listing succeeded.
- Expanded the disposable PostgreSQL test to verify the prior app's legacy document number RPC, explicit order insert/read/update and Storage writes after the four migrations. The existing concurrency and rollback checks still pass. Synthetic data was confined to the disposable database.
- A recoverable production database backup could not be verified. No configured PostgreSQL connection credential was found in the checked workspace or standard local credential locations. This chat could not open the backup dashboard. Stopped before the Canvas restriction, shop migrations, attachment copying, admin pin, deployment or firewall changes. All legacy public sources remain in place.

## 2026-11-29 · Verify hosted security and prepare approval

- Requested a completed hosted audit, Canvas compatibility, production attachment and admin verification, and a rollout for approval. Restored Supabase dashboard operator access and queried catalogs read-only. Verified hosted Auth limits, RLS and Storage grants, actual Vercel Production admin identity, live deployment protection and firewall state.
- Found overly broad Canvas Storage access on the private bucket. Compared the live Canvas commit with the source and confirmed its project-list baseline. Expanded the disposable PostgreSQL fixture to cover a separate Canvas restriction and shop rollback isolation. All five legacy attachments passed public/service read and hash comparison. Three current short links worked.
- Recorded outcomes in PRODUCTION_SECURITY_ROLLOUT.md. No production changes. Canvas containment, production UUID configuration, actual private copying, promotion and later public-file removal require approval.

## 2026-11-29 · Prepare security hardening for release

- Requested full production audit, hardening, and safe verification. Used an isolated branch from verified production main. Implemented dependency updates, atomic PostgreSQL quotas, idempotent checkout, private customer files, verified-copy tooling, avatar quotas and shop-only admin lookups; removed public dynamic image writes.
- Main changes are in app/api, app/lib/security, app/lib/supabase and the supabase-security SQL files. Verification covers npm audit, typecheck/build, 12 existing tests, PostgreSQL concurrency/rollback, local HTTP routes and an ephemeral Supabase stack. Full evidence and release order are in SECURITY_HARDENING.md.
- Hosted policy and Auth settings require renewed privileged access. The attachment inventory was read-only. Production deployment and removal of the verified legacy public copies remain approval gates.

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

## 2026-12-26 — Wand option photos and darker renders

Requested a gallery jump on selection and a moderately darker brown. Updated ProductSelection, ProductPriceOption, product-options normalization/tests and AdminProductsManager. Rendered the three supplied wand models in chestnut, two views each. Checked Android parsing, TypeScript and 11 product tests. Targeted lint has one existing hook warning in AdminProductsManager. Verify the deployed FAHP001 gallery after catalog refresh. Physical filament color is approximate.
