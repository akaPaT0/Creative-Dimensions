# Decisions

## 2026-12-26 · New Arrivals and Featured show newest to oldest

- Owner's rule for the website and the app. Products had no date and no list was sorted, so both showed the database's storage order. Added `products.created_at` (set by the database on insert) and one shared sort, `newestFirst`. Existing products use their first photo upload as the date; products imported in March 2026 therefore follow import order. The old "Sort: Featured" menu entry listed every product; it is now "Sort: Newest" plus "Featured only", which filters. `/api/products` became static and tag-cleared, because its 5-minute CDN copy ignored Admin saves. Uploaded profile photos moved to their own metadata field, because Google sign-in overwrote them. Rules in AGENTS.md.

## 2026-12-19 · Show iPhone Safari visitors how to add the shop to their home screen

- iPhone gives websites no install prompt, so the owner asked for a small banner on iPhone and iPad Safari with the Share then Add to Home Screen steps. It runs only in the browser, can be closed (remembered for 30 days) and stays off checkout, cart, sign-in and admin pages.

## 2026-12-15 · iPhone gets the website as a home-screen app, not an App Store app

- The owner won't pay Apple's $99 a year for a developer account. iPhone customers install the shop from Safari with Add to Home Screen instead. It opens full screen with its own icon and name. The icons reuse the Android app's launcher art so both apps look the same.

## 2026-12-14 · Block SEO tool crawlers in robots.txt only

- The owner doesn't want competitors mapping the shop with SEO tools, so AhrefsBot, SemrushBot, MJ12bot (Majestic) and Moz's rogerbot and dotbot are disallowed in `robots.ts`. These tools respect robots.txt. AI bots, search engines, link previews, Meta's crawler and the Internet Archive stay allowed. No middleware or firewall blocking.

## 2026-12-14 · Never block AI crawlers or assistants

- The owner says most customers (about 90 to 95%) find the shop through AI recommendations, so AI crawlers, AI search bots and AI assistants stay allowed in `robots.ts`, the middleware and any Vercel firewall rule. Free-plan usage is saved by making pages cheaper to serve, not by turning bots away.

## 2026-12-14 · Cached product list never caches a failed read

- `getProducts` throws when Supabase fails instead of returning an empty list, because with the one-day cache an empty list would leave the shop empty for up to a day. Next.js keeps the last good page instead.

## 2026-12-14 · Pages update on change, with a daily safety net

- Shop and review pages stay cached until an admin change clears them (the `products` tag, or `revalidatePath` for reviews), with a one-day fallback for edits made directly in Supabase. Timed one-minute refreshes used free-plan server time without showing anything new.

## 2026-12-14 · Moderate review photos with the review

- Keep the existing guest/WhatsApp form and Turnstile checks. Android renders the public review feed in Compose and opens the same first-party form for submission.
- Re-encode JPEG, PNG and WebP into two metadata-free WebP sizes. Keep the bucket private and serve optimized images through an approval-checked, uncached endpoint. The admin preview requires the existing admin session. Order references stay in admin.
- Keep photos through a reversible hide of an approved review. Rejecting a pending review or deleting a review detaches and queues its photos for removal. A timed reservation covers interrupted uploads and the admin review dashboard retries queued cleanup.

## 2026-12-02 · Customer inbox and device push

- The shop service role owns inbox, broadcast and device access. An all-platform broadcast uses existing shop evidence such as profiles, orders, likes, wishlists, addresses and registered devices. Platform-specific inbox rows use device associations. Liked-product broadcasts use `user_likes`. The per-device promo preference controls promotional push delivery.
- Existing made-to-order listings default to available. The product editor can mark a listing temporarily unavailable while the shop continues to show it and lets customers like it. Checkout checks availability on the server. Product alerts use separate transactional 24-hour limits for availability and price.
- Website push starts after explicit interaction. Sign-out unsubscribes the browser’s account-linked endpoint. Notification clicks open same-origin paths and pass the notification ID to the existing analytics tracker.

## 2026-12-02 · First-party analytics in the shop's own database

- Store visits, events, bot hits and share links in `cd_analytics_*` tables in the shared Supabase project, written only by server code with the service role. No third-party analytics scripts, so the CSP is unchanged. Keep 12 months (`cd_analytics_purge`, called occasionally by `/api/a`).
- Bots are logged by `proxy.ts`; people by the browser tracker. Order events are written only by `/api/orders`, never accepted from the browser. Share codes are generated in the browser so `navigator.share` keeps the tap's user activation.
- Writes are on only for the production deployment by default, so local and preview testing does not mix into the live figures.

## 2026-11-30 · Account deletion keeps orders unlinked

- Deleting an account removes the login, profile, addresses, likes and wishlist and keeps orders with `user_id` null for business records. Logins shared with Canvas, mailboxes or companies are deleted by support, not self-service, because the identity is shared across apps.

## 2026-11-30 · Google sign-in uses the existing web customer session

- Use the shop-specific Supabase provider `custom:creative-dimensions-google` with SHA-256 PKCE. Keep its verifier and return path in tab storage and transfer the successful session into the shop's existing browser client. Email/password, signup confirmation and reset keep their separate existing flows.
- Use the exact callback `https://www.creativedimensionslb.com/auth/callback`. Add it to the shared project's redirect allowlist as part of the web release. Keep the project's Site URL, default Google provider and shared mail settings.

## 2026-11-29 · Protect the shop within the shared Supabase project

- Use service-only PostgreSQL quotas and serialized checkout so instances share enforcement. Keep the existing database, price validation and order shape. Use independent short and long application quotas where appropriate.
- Keep bundled catalog WebPs and serve originals for unbundled photos. The compatibility image endpoint redirects and cannot create objects.
- Store shop customer files in a private bucket, separate from catalog and Canvas assets. New share links expire in seven days. Preserve legacy staff links with access checks. Copy and verify old bytes before a separately approved public removal.
- Use actual shop orders as evidence for analytics membership. Bind the production administrator to one verified Auth UUID and confirmed email. Shared Auth configuration stays a coordinated release decision.
- Treat Canvas Storage containment as a separate, reversible change. Preserve Canvas's authenticated database paths and server-signed assets. Verify actual production attachment copies before a separately approved retirement of public sources. Stage the shop build behind deployment protection and promote that same build after smoke tests.

## 2026-11-24 - Serve the existing catalog's resized photos as static files

- Bundle the current catalog's 160, 400, 800 and 1600 px WebPs under `public/catalog-variants/`. Each filename hashes the image bytes, so the CDN can cache it as immutable. The custom loader, product sharing metadata, structured data and image sitemap resolve bundled photos on the shop domain.
- Use `/api/img` for photos outside the bundle, including new uploads and replacements with a new source version. Keep source photos in their existing storage during this release. Making them private requires a separate storage and upload migration.

## 2026-11-20 - Resize photos ourselves instead of Vercel Image Optimization

- The free Vercel plan allows 5,000 image transformations a month. Each photo was offered in up to 10 widths, so the limit ran out and every uncached photo returned an error. The owner chose to make our own sizes and keep Vercel's optimizer off rather than upgrade.
- `next/image` uses the custom loader in `app/lib/image-loader.ts`. Our own photos (product_images in Supabase and image files in /public) go through `/api/img`, which makes a WebP copy at 160, 400, 800 or 1600 px on first request, keeps it under `_variants/` in the product_images bucket, and is cached by Vercel's CDN for a year. Other images are shown as they are. Originals stay untouched, so the lossless Christmas and Halloween files are kept.
- Admin uploads add `?v=<time>` to photo URLs because a replaced photo keeps its file name; this gives it new cached copies. Editing a product no longer deletes newly uploaded photos that reuse the old file names.

## 2026-11-14 - Overlapping seasons share one homepage section as tabs

- Owner sells Berbara (Dec 4) and Christmas at the same time and chose one section with tabs over stacked sections. Christmas is first at the owner's request. Seasons end by date rather than by manual redeploy; Berbara reuses the Halloween catalogue.

## 2026-11-14 - Personalised names and price options are per-product opt-ins

- Owner: only custom items should ask for a name; non-custom items keep today's flow. Both features default off and are enabled per product in admin.
- Store settings in two nullable jsonb columns on `products` rather than overloading `variants`. Prices always come from the product on the server; the cart only carries the option label and typed text. Each distinct name is its own cart line.

## 2026-11-14 - Christmas publication and direct imagegen cutouts

- Owner rejected manual mask refinement and explicitly requested direct imagegen cutouts composited onto the exact saved background. Use generated RGB and alpha directly; no source RGB restoration or re-segmentation. This supersedes earlier original-photo-only rules for this Christmas batch. Preserve source references, cutouts, prompts and editable layers locally. Imagegen rejected the Stitch cutout; retain the supplied unmodified photo for that listing.
- Publish 33 new listings in top-level `christmas`: 18 supplied in chat plus all 15 distinct catalogue listings. Preserve their prices, $12 ornament set and $15 nine-bauble set. Spiral trees are $8 and tall gnomes $7, each in green/red/white; sculpted deer $6.50 white only. Tree clicker $6 includes a stylized exploded-view illustration using the existing fidget clicker's presentation. Per the parallel personalization release handoff, eight name-based listings use required per-product text fields; photo products retain the custom request flow. Price options remain off because each listing has one approved price.
- Use isolated `codex/christmas-release` based on current main and the existing category/product/checkout components. Insert only these new rows and immutable assets; preserve all existing products. The publisher is insert-only and must not be used to update future image changes.

## 2026-11-09 - Publish the Halloween collection

- Owner authorized publishing all eight prepared listings under the top-level category `halloween` (display label Halloween). Group them into candy-bowls, pots, figurines, wall-decor and lanterns. Retain the existing category/product page components, image-linked variant/cart behavior and canonical URL pattern.
- Prices: Ghost Bowl $20, Stitched Skull Bowl $20, Pumpkin Bowl $15, Skull Pot $13, Screaming Ghost Bowl $22, Flexi Skeleton $7, Bat Wall Decor Pack $5 per pack, Coffin Lantern $11 each with Green Bats, Orange Ghosts and Red Spiderweb options. The bat listing promises four designs; do not invent extra quantity, dimensions, mounting supplies, sweets or lantern power/light inclusion details.
- Preserve the owner's exact `2.png` composition and original product photo layers. Publish the 22 approved exports as pixel-identical lossless WebP files in the existing public Supabase product_images bucket. The public catalog manifest is `catalog/halloween-2026.json`; source photos and editable artwork remain in the original checkout's local product-drafts directory.
- Publish only these new rows; never replace the full products table. `scripts/publish-halloween.mjs` defaults to dry run, backs up the existing catalog under ignored .vercel, verifies asset hashes and existing rows, and inserts the batch atomically. Keep unfinished Google sign-in off production.

## 2026-11-08 - Release password recovery without Google sign-in

- Use a shop-specific Resend sender with Supabase recovery tokens and keep the shared Supabase mail configuration. Apply Turnstile only to the new reset request form. The reset link opens without consuming the token. Saving the new password consumes the token in a server-only session and returns the customer to the existing sign-in flow.
- Continue unfinished Google sign-in work on codex/creative-dimensions-google-sign-in. Keep production on main.

## 2026-10-28 - Canonical product navigation

- Keep www as the existing canonical production host. Use Vercel's permanent 308 apex-to-www redirect; preserve path and query.
- Reuse one lightweight product URL helper for server and client navigation. Preserve the established slug normalization used by product lookup, metadata and sitemaps; do not rewrite stored product data.
- Pass categories into recommendation cards instead of assuming keychains. Redirect legacy noncanonical product slugs permanently after confirming the product exists.
- Address demonstrated URL/navigation defects without claiming that they alone explain Google's scheduling. Indexing and branded sitelinks remain Google-controlled outcomes.

## 2026-12-26 — Optional price option photos

Use an optional image URL on each price option and resolve it against the product gallery when tapped. This survives reordering, requires no database migration and keeps cart choices independent of manual browsing. Missing or unlinked photos leave the gallery alone. Prices and checkout continue to use the existing label and price.
