# Project state

## Category share cards (2026-12-26, awaiting the owner's yes)

- Branch `claude/share-cards`: shareable `/shop?filter=...` links for 8 more categories with the redone cards. Do not merge or deploy before he approves the pictures.

## New Arrivals and Featured newest first (2026-12-26, released on main)

- Branch `claude/newest-first`, merged to main at the owner's request. `supabase-product-created-at.sql` was applied to the live database first (75 of 75 products dated). Android build 35 has the matching app changes. Rollback: redeploy `dpl_CACAnotqz36qnxh6MvHURPsDc7RT` (main `f2d7219`); the extra `created_at` column can stay. The profile photo fix has not been tested with a real signed-in account.

## Customer review photos (2026-12-14)

- Local web branch adds up to three optional product photos to the guest and signed-in review form. Admin → Reviews previews photos before approving. Approved thumbnails and full images appear with the review on the homepage and at /reviews.
- The additive supabase-review-photos.sql migration is unapplied. It creates the private WebP bucket and service-only cleanup queue. The existing review status controls every public photo response. Apply the migration in staging before enabling photo submissions.
- Native Android work is on codex/review-photos-android. It reads GET /api/reviews and renders an in-app photo gallery. The existing /review form handles submissions from Android, WhatsApp and the web.

## Shareable custom order link (2026-12-02)

- `claude/custom-order-link` adds `/custom-order` as a public link to the homepage quote popup. The redirect preserves attribution parameters. The Navbar opens the existing form and clears the one-time URL parameter. Pending release.

## Customer notifications (2026-12-02)

- Local branch `claude/notifications` adds the website inbox, browser Web Push and Android inbox/device APIs and FCM delivery. Admin Notifications composes promo/event broadcasts, tests an admin’s devices and shows delivery counts. Order status changes, restored availability and lower listing prices enqueue notices after successful admin edits. Reviews currently support moderation only.
- `supabase-notifications.sql` adds the three service-role tables and RPCs, a six-month inbox purge, and `products.available` with a default of true. It depends on the existing shop auth, orders and rate-limit schema. The migration is unapplied.
- Web Push requires `WEB_PUSH_PUBLIC_KEY`, matching `NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` and `WEB_PUSH_SUBJECT` (`mailto:support@creativedimensionslb.com`). Android requires `FIREBASE_SERVICE_ACCOUNT` (base64-encoded service-account JSON). Unconfigured providers skip push and inbox writes continue. Existing Supabase and admin authentication settings apply.

## First-party analytics, collection half (2026-12-02)

- Branch `claude/analytics-collect` from `origin/main`. Unreleased; `supabase-analytics.sql` is not applied. Collection writes only when `VERCEL_ENV=production` unless `CD_ANALYTICS=on|off` overrides it, so local and preview runs never write by default.
- `proxy.ts` logs known bots (list in `app/lib/analytics/bots.ts`) to `cd_analytics_bot_hits` after the response. `app/components/AnalyticsTracker.tsx` (root layout) and `app/lib/analytics/track.ts` record human visits and shop events to `POST /api/a`; `/api/orders` writes `order_placed` server-side. Share buttons add `?s=<code>`. Privacy policy has a "Visit statistics" section. The admin dashboard is built separately against the same contract.
## Admin analytics dashboard branch (2026-12-02)

- `claude/analytics-dashboard` adds `/admin/analytics` (Admin nav: Analytics) with Overview, Sources, AI & bots, Shared links, Products and Journeys, a date range (today, 7/30/90 days, custom) and source/device/country/platform filters. Admin-only reads live under `/api/admin/analytics/{facets,overview,sources,bots,shares,products,journeys,journeys/[id]}` and use the `cd_analytics_*` tables from the shared analytics contract; the collection side and tables migration are on a separate branch. Until those tables exist the page shows "No analytics data yet". Optional, unapplied helper functions: `supabase-analytics-dashboard-helpers.sql`. Unreleased; not pushed or deployed.

## Content Security Policy branch (2026-12-01)

- `claude/csp` adds a full CSP and HSTS in `next.config.ts` (see WORKLOG). Unreleased. Before release, check a Vercel preview: Google sign-in round trip, a signed-in account page, a real Turnstile challenge and the 3D previews. Vercel preview toolbar (vercel.live) is intentionally not allowed. Any new third-party script, API, image host or embed must be added to the policy.

## Website Google sign-in branch (2026-11-30)

- `codex/web-google-sign-in`, based on the security-hardened build `24505f4`, adds Google to the existing web sign-in and signup modal. The shop uses its existing Supabase customer session. The older `codex/creative-dimensions-google-sign-in` draft predates the current shop and is superseded for this feature.
- Supabase sends the current localhost callback to `http://localhost:3000/auth/callback`. The production callback request instead falls back to the Creative Canvas Site URL. The web release needs the exact shop callback allowlisted, then a real Google account sign-in and existing-customer session check before promotion. No production auth settings or deployment were changed for this branch.

## Security hardening release candidate (2026-11-29)

- The local codex/security-hardening branch updates dependencies, application quotas, checkout idempotency, customer storage, image handling, avatar limits and shop admin isolation. Production still serves the prior build. See SECURITY_HARDENING.md for release gates and rollback.
- Disposable PostgreSQL and Supabase tests covered real concurrency, signed downloads, ownership and migration. The authenticated hosted audit verified Auth settings, RLS, five readable legacy files, the admin identity and the absence of a custom WAF. It found broad browser access in Canvas Storage policies. See PRODUCTION_SECURITY_ROLLOUT.md for the separate Canvas proposal and approval sequence. The Production admin UUID variable and private legacy copies are pending approval.

## Static catalog photos (2026-11-24)

- The storefront bundles four WebP sizes each for 162 photos found across 67 catalog listings. The browser selects a size and requests a static file from the shop CDN. The release includes 260 generated copies and 388 reused variant mappings.
- New and replaced photos outside this snapshot use `/api/img`. Existing public originals remain accessible in Supabase.

## Homepage seasonal tabs: Christmas and Berbara (2026-11-14, live)

- PR akaPaT0/Creative-Dimensions#4 squash-merged as `2ded973`. The seasonal section under the hero shows a tab per live season: Christmas (first, default) and Berbara (Halloween products and orange theme, links to `/shop/halloween`).
- Config is `app/lib/home-event.ts`: saved presets `christmas`, `berbara`, `halloween` with optional `startsAt`/`endsAt`; `ACTIVE_HOME_EVENTS` sets order. Berbara `endsAt` is `2026-12-05T00:00:00+02:00`; homepage ISR is 60 s, so Christmas shows alone from Dec 5 without a deploy. With one season live, no tabs render; with none, the hero falls back to the product collage.
- Possible follow-up offered to owner: a dedicated `/shop/berbara` page instead of linking to the Halloween category.

## Personalised names and price options (2026-11-14, live)

- Released: PR akaPaT0/Creative-Dimensions#3 squash-merged as `27b9ae0` (includes Christmas commit 198ce48). Vercel production `dpl_Hyn3VjSjHGAbfWhDb8YmA92gnrp7` READY on www and apex; previous `dpl_HFuTfspZJvCJCQiG5gPUtNzCCxcX` is the rollback point. Live checks: home, shop, Christmas list and product, Halloween lantern, cart, checkout and products API return 200; lantern add-to-cart on the live site kept its colour with no name box or picker and no console errors. Eight Christmas name-based listings now have required text fields; price options remain off.
- Handoff for Codex on posting Christmas items with these settings: original checkout `product-drafts/NOTE-FOR-CODEX-names-and-price-options.md`.

- Per-product opt-in features, off by default: a "Name" text field (`personalization`) and priced choices (`priceOptions`, e.g. "1 snowman" / "Full set of 5"). Admin product editor has both controls. Product page, cart, checkout, orders API, invoice and Telegram carry them; the orders API re-validates the option and name and charges the option price from the product. With options, admin save sets the base `priceUSD` to the cheapest option; listings show "From $X".
- All cart readers now share `app/lib/cart-items.ts` (previously four copies that dropped unknown fields on re-save).
- Production Supabase `products` now has nullable jsonb columns `priceOptions` and `personalization` (owner approved; migration `products_price_options_and_personalization`, file `supabase-product-options.sql`). All 44 existing rows verified unchanged; new columns NULL everywhere. Live site returned 200 afterwards.
- Verified locally with temporary in-memory product settings (removed): picker, required name, separate lines per name, cart totals, "From $" listings, ordinary products unchanged. TypeScript and 10 Node tests pass. A real order end-to-end (order row, invoice, Telegram) is not yet exercised.
- Pending: one real test order with a name and an option (order row, invoice, Telegram); owner to give snowman option prices; Christmas name fields are enabled on eight listings and their custom-request name wording removed. Photo products stay on custom request.

## Christmas collection (2026-11-14)

- Published 33 new Supabase listings CH001–CH033 with 38 lossless WebP images; 67 total products. Readback verified all 34 earlier rows unchanged. Scope is 18 attachment products plus all 15 distinct listings from the owner's catalogue. Public rows, assets and hashes: `catalog/christmas-2026.json`.
- Spiral trees ($8) and tall gnomes ($7) have image-linked green/red/white choices. Sculpted seated deer is $6.50, white only. The $6 Christmas tree clicker has regular and illustrative exploded gallery views. PDF sets retain $12 set pricing and $15 for nine baubles. Eight name-based listings use required product name fields (family names up to 60 characters; other names up to 20). Photo products retain custom requests.
- Final images use direct imagegen RGBA cutouts over the exact original `2.png`; manual segmentation/source RGB restoration drafts are superseded. Imagegen rejected the Stitch cutout, so that listing uses the unmodified supplied photo. Local sources, cutouts, layered OpenRaster files, prompts and QA are in the original checkout's `product-drafts/christmas-batch-2026/`.
- Category/product routes, shop filter, footer/admin choices, SEO labels and sitemap are included. Release isolated in `codex/christmas-release`; original Google work preserved. Production app commit `0e09e21` is live as Vercel `dpl_9vYweqvkLwYzVrMELnSbJ3s3TVBi` (READY on www/apex), including the parallel name/options release.
- Verification complete: production build/TypeScript, ten URL/cart/options tests, all 33 local and live product pages, category links, prices, canonical URLs, colour selections, eight name-field opt-ins, sitemap and all 38 image hashes passed. Image QA, lossless/background invariants and database readback passed. No real checkout/order transaction was placed.

## Halloween collection (2026-11-09)

- Lantern gallery improvement: HA008 now has three clearer unlit front views from the larger second source photo, followed by its four original lit/comparison views (seven lantern images, 25 across the collection). Source crops are 566–584 pixels tall versus roughly 400 previously; this uses original photograph detail, not generative reconstruction. Exact background and separate original-photo layers are preserved. Current gallery override and hashes are in catalog/halloween-lantern-gallery-v3.json; halloween-2026.json remains the initial publication snapshot and its insert-only publisher should not be rerun to update existing listings. Price remains $11 and there are still three choices, with both lit/unlit photos mapped to each.
- Owner authorized production publication of eight prepared products under `/shop/halloween`: Ghost Candy Bowl $20, Stitched Skull Candy Bowl $20, Pumpkin Candy Bowl $15, Skull Pot $13, Screaming Ghost Candy Bowl $22, Flexi Skeleton $7, Bat Wall Decor Pack $5 per pack, and Halloween Coffin Lantern $11 each. Coffin variants are Green Bats, Orange Ghosts and Red Spiderweb, using the existing image-linked selection/cart flow. Other products retain their single approved colour.
- Published eight new Supabase rows HA001–HA008 and 22 public lossless WebP images under product_images/halloween. Readback verified the 26 existing product rows were unchanged (34 total). Every uploaded hash matches a pixel-identical conversion of the approved original-photo-v2 export over the exact original 2.png background.
- Category/product routes reuse CategoryPage and ProductPage. Halloween is included in shop filters, footer, admin category choices, metadata labels and sitemap. `catalog/halloween-2026.json` records the public rows, assets and hashes; scripts/publish-halloween.mjs is an insert-only dry-run-by-default publisher, and scripts/verify-halloween.mjs audits storefront routes and variant mapping.
- Local source photos, layered artwork and draft JSON remain under C:/Users/Patrick/Desktop/CreativeDimensions/Creative-Dimensions/product-drafts. Unconfirmed dimensions, bat count beyond four designs, mounting supplies, sweets and lantern light/power details are omitted from product claims. Google sign-in remains outside this release.
- Code f2c1e35 is on main. Vercel production deployment dpl_HGs5MPzyWUnZv8hhx4kaUCH7uj7G is READY and serves www/apex. Production build/TypeScript, existing URL tests and manifest variant/cart checks passed. Local and live HTTP verification passed for all eight product pages, category, prices, canonical URLs, gallery references, lantern options, sitemap, existing pages and Next image optimization. Google /auth/google remains 404. New/clean touched files pass lint; two existing files retain pre-existing any-type lint errors (category edits add one line each).

## Sign-in navigation (2026-11-09)

- Standalone sign-in and sign-up pages send authenticated users to `/user` after the auth provider finishes loading. A successful login no longer leaves the closed form on the sign-in landing page.

## Shop password recovery (2026-11-08)

- Password recovery is live from code commit `23a4e7a`. Verified READY Git deployment `dpl_2cC8FETkFDLdjQ3JUf5ygPgNVNe6` serves www and apex. Production `CD_RESEND_API_KEY`, `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` are configured. The live bot check completed, and Resend confirmed delivery from Creative Dimensions <support@creativedimensionslb.com> with the canonical reset link.
- Recovery links point to the canonical shop and keep the one-time Supabase token in the fragment. The server consumes it when the customer submits the new password. Customers sign in again after success.
- Google sign-in is being developed on codex/creative-dimensions-google-sign-in. Production continues to use the existing shop sign-in and account session.

## SEO and indexing (2026-10-28)

- Canonical production origin: `https://www.creativedimensionslb.com`. Vercel apex-domain routing uses a permanent 308 redirect to www, verified by HTTP. Domain routing is hosted configuration, not a Next.js redirect rule.
- Public product navigation uses `app/lib/product-url.ts`, sharing slug normalization with metadata and sitemap generation. Category cards, homepage features, catalog search and recommendations must use canonical category/slug paths. Recommendations carry the actual category. Product routes permanently redirect legacy unnormalized slugs.
- Custom quote has its own title, description and canonical via `app/custom-quote/layout.tsx`.
- Search Console domain property is `sc-domain:creativedimensionslb.com`; the non-www URL-prefix property excludes the www production host. Indexing report dated Oct 23: 5 indexed pages, 32 discovered/unindexed, 3 redirected, 1 historical redirect error. Live sitemap: 37 URLs including 26 products. No indexing improvement has been claimed yet.
- Crawl stats updated Oct 27: hosts report no problems; 489 requests in the last 90 days, 244 ms average response, discovery below 1%. Google has mainly refreshed existing URLs. A server outage is not established as the cause of the indexing backlog.
- Direct indexing requests failed twice because Google's reCAPTCHA service could not connect. Retry through Search Console when verification works; do not record a submission without Google's success confirmation.
- Released code: `e2bda8f` on main, verified READY production deployment `dpl_6kXE974AFCpdN9Xxgy3pWWpei2kE`. Production audit passed all 37 sitemap URLs, including all 26 products, with no observed canonical, status, noindex or JSON-LD parsing failures. The fidget product now has canonical links from two audited pages; all products have inbound links in the audited HTML.
- Local verification: production build including TypeScript, 3 URL regression tests, focused ESLint and HTTP checks passed. Deployed HTTP checks also passed for old-slug 308, canonical fidget link, recommendation categories and custom-quote metadata.
- Google confirmed successful resubmission of `https://www.creativedimensionslb.com/sitemap.xml` on Oct 28. This does not confirm indexing. Individual indexing requests remain blocked by reCAPTCHA connectivity; no automatic follow-up has been scheduled.

## Collaboration

- This change was isolated from the dirty original checkout. Original uncommitted auth/commerce changes were neither copied nor released. Do not reset or synchronize that checkout without inspecting its state.
- Commerce architecture and setup are documented in README.md. This SEO change does not alter auth, database access, checkout, pricing, orders or admin behavior.

## 2026-12-26 — Wand gallery

FAHP001 uses three $7 price options, each linked by image URL to its full-length chestnut render. Admin price options can link an existing gallery photo. The website jumps to the linked slide on selection. The native Android choice parser continues to use label and price only.
