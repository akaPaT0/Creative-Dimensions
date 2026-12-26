# Rules for AI agents and contributors

The shop runs on Vercel's free (Hobby) plan. Server time, page requests and image transformations are capped for the whole team, and when a cap runs out Vercel pauses every project. Read these rules before changing caching, pages or images. Don't loosen them without the owner's explicit OK.

## The Android app uses this site too

- The shop has an Android app (`com.creativedimensionslb.shop`, code under `android/` on the `codex/android-beta` branch). It reads `/api/products` (and keeps its last good copy when that call fails), `/api/orders`, `/api/addresses`, `/api/profile`, `/api/reviews`, `/api/promocodes`, `/api/app-promo`, `/api/notifications/*`, `/api/a`, `/api/account/delete` and some `/api/admin/*` routes, and opens `/shop/...` links through app links (`public/.well-known/assetlinks.json`).
- Before changing any of those routes, their response shape or status codes, caching, `assetlinks.json` or product URLs, check what the app expects. Don't break the app to fix the website.

## Owner alerts on the Android app come from the server

- New orders, custom-quote starts and new reviews reach the owner's phone as FCM pushes that the website sends (`app/lib/notify/admin-orders.ts`, called from `app/api/orders`, `app/api/custom-request` and `app/api/reviews`). Keep them server-side, high priority and with a `notification` payload, so Android shows them even when the app has been closed for days.
- Don't rely on the app's 15-minute background check (`AdminAlertsWorker` in the Android code) for owner alerts. Android delays that check to about once a day when the app hasn't been opened for a while, which is why review alerts stopped arriving in December 2026. It's only a backup.

## iPhone customers use the website as an app (no App Store app)

- There is no iOS App Store app on purpose: the owner won't pay Apple's $99 a year. iPhone customers add the shop to their home screen from Safari (Share > Add to Home Screen) and it opens full screen like an app. This is set up by `app/manifest.ts` (`display: "standalone"`), `appleWebApp` and `icons.apple` in `app/layout.tsx`, `public/apple-touch-icon.png` (180 px) and `public/icons/` (192 px, 512 px and a 512 px maskable icon).
- Don't remove or rename these files, don't change `display` away from `standalone`, and don't switch the iPhone icon back to the see-through `app/icon.png`: iPhone fills see-through parts with black. Keep the icons opaque and in the same style as the Android app's launcher icon (the swoosh on the dark background).
- These are static files and a manifest built once at deploy time, so they add no server work. Keep it that way: no per-visit manifest, and no offline caching in `public/sw.js` without checking the free-plan rules above. `public/sw.js` handles push notifications only.
- iPhone never shows an install prompt for websites, so `app/components/IosInstallBanner.tsx` shows a small banner in Safari on iPhone and iPad with the two steps (Share, then Add to Home Screen). Keep it: shown only in real iPhone/iPad Safari (the user agent must have "Version/" and "Safari/"; in-app browsers and other iPhone browsers are excluded), placed at the top under the header so it never covers the bottom controls (the shop's mobile Filter button and filter sheet, back-to-top, music player) and never when the shop is already opened from the home screen, rendered only in the browser after load (no change to the server HTML, so pages stay static and bots never see it), closable with the choice remembered in localStorage for 30 days, and hidden on cart, checkout, sign-in, admin and other pages where it would get in the way. Don't turn it into a full-screen popup, don't show it on Android or desktop, and don't add server work for it.
- Don't add `prefer_related_applications` or `related_applications` to the manifest without the owner's OK, because it would change how Android phones offer the install.

## Caching: pages update when something changes, not on a timer

- Shop, product, home, about and reviews pages are static. They are rebuilt only when an admin change clears their cache: product saves call `revalidateTag("products")` in `app/lib/products-db.ts`, and review moderation calls `revalidatePath`.
- The only time-based refresh is a once-a-day safety net (`revalidate = 86400`, and `revalidate: 86400` on `getProducts`).
- Never add a short time-based refresh (60 seconds, 5 minutes, 1 hour) to these pages or to `getProducts`. In December 2026 a 60-second refresh used 90% of the free plan's server time.
- `/api/products` (the Android app's product list) is static too and is cleared by the same tag, so Admin edits reach the app at once. Never give it an `s-maxage`/`stale-while-revalidate` header: that copy ignores Admin saves. In December 2026 it made edits take 5 to 35 minutes to reach the app.
- Any new code that writes products must clear the `products` tag, and any new code that changes what a cached page shows must clear that page. Don't shorten the timer to make a change show up.
- A cached loader must never turn a failed database read into an empty list, because the empty result would be cached for a day and the shop would look empty. `getProducts` throws instead, so Next.js keeps the last good page.
- Don't turn a static page into a dynamic one (cookies, headers or `no-store` in the page) unless the page really needs per-visitor data.

## New Arrivals and Featured: newest to oldest

- Owner's rule (Dec 26 2026): every New Arrivals list and every Featured list shows the newest product first and the oldest last, on the website AND in the Android app. "Newest" means the date the product was added, not the date it was edited or marked New or Featured.
- Always sort these lists with `newestFirst` (`app/lib/newest-first.ts`). It covers the homepage Featured row (sorted before it is cut to 10), "Signature Prints" and the New Arrivals tab on `/shop`, and `/shop/new-arrivals`. Any new list of new or featured products must use it too. A price sort the customer picks still wins.
- "Featured" always means ONLY products marked Featured in Admin; never list other products under that word (owner's complaint, Dec 26 2026: "Sort: Featured" listed everything). The `/shop` grid and the app's Shop tab default to "Sort: Newest"; "Featured only" in the same menu is the Featured chip. "Signature Prints" is a separate row above the grid. The grid has a Featured chip, and "See all" next to Featured on the homepage opens `/shop#featured` (the grid, scrolled to and filtered). Every category button writes its own shareable link the same way (`/shop#fanboys`), and the app opens those links filtered too. Filters listed in `app/lib/shop-share.ts` use `/shop?filter=featured` instead, because link previews never see a hash: a rewrite serves each from a prebuilt page with its own title, text and ready-made image. Never read `searchParams` in the Shop page (it would run on the server for every visit). "Browse all" next to Signature Prints clears the filters and scrolls to the grid; the title must stay visible below the header and the app banner. Keep the website and app the same. `/api/products` must return `featuredFirst` order: Android builds up to 34 do no sorting and show the order they receive.
- Category share cards (`public/share/*.jpg`, the pictures WhatsApp shows for `/shop?filter=...`) follow the owner's rules of Dec 26 2026, after he rejected cards made from raw product photos with a different background each:
  - Never put a product photo with its own background on a card. Cut the product out first with Nano Banana 3 in Google Flow, using a strict prompt: "remove the background only, keep the object exactly identical" (flat green background, or magenta for green products, then key it out locally).
  - Compare every cut-out with the website photo, side by side and by measurement. Reject it if shape, text, colour or detail changed. If Flow refuses a product, leave that product out.
  - A product that lights up is shown switched on, from its lit photo, with its glow on the stage (`"g":1` in `cards.json`). The owner rejected the unlit Marvel lightbox because it looked like a flat sign. That lit cut-out was cut along its straight edges locally, so its faces are the photo's own pixels.
  - One look for all: the dark stage of the homepage hero, one huge Anton word in the cream-to-orange gradient, products standing on the same floor at a matching scale with the same light and shadow. No boxes, frames or per-photo backgrounds. The word must stay readable at WhatsApp size.
  - Cards are finished 1200x630 JPEGs, never drawn on the server. A changed picture always gets a NEW file name (update `app/lib/shop-share.ts`), because WhatsApp keeps the old one.
  - Cut-outs, layout and generator are in `catalog/share-cards/` (`node catalog/share-cards/build.cjs`). Show the owner every new card and wait for his yes before releasing.
- Never rely on the order the database returns: without a sort it is random and changes when a product is edited. That was the bug.
- The date is `products.created_at`, which the database fills in when a row is inserted (`supabase-product-created-at.sql`). Never write it when saving an edit. `app/lib/product-added-dates.ts` holds the dates of the 75 older products as a fallback; don't add new ones there.
- `/api/products` sends it as `createdAt`, and the Android app (build 35 and up) sorts with it. Don't remove or rename that field.
- Sorting happens when the static page is built or in the browser, so it costs no extra Vercel server time. Keep it that way: no dynamic pages, extra queries or shorter timers for it.

## Profile photos: the uploaded photo wins over Google's

- Read a user's photo with `userAvatar` (`app/lib/avatar.ts`), never `user_metadata.avatar_url` directly: Supabase replaces that field with the Google photo at every Google sign-in. The uploaded photo is kept in `user_metadata.shop_avatar_url` and `profiles.avatar_url`. The Android app reads the same field.

## Images: never through Vercel's image optimizer

- Since November 2026 photos are pre-scaled WebP files at 160, 400, 800 and 1600 px. Bundled catalog photos live in `public/catalog-variants/`, and other photos go through `/api/img`, which makes each size once and lets the CDN cache it for a year.
- `next/image` must keep using the custom loader in `app/lib/image-loader.ts` (`images.loader: "custom"` in `next.config.ts`). Don't remove it, don't switch back to the default loader, and don't add images that need Vercel's optimizer. The free plan allows 5,000 transformations a month and ran out in November 2026.

## Holiday theme (Christmas decorations)

- Snowfall over the page (small dots, soft flakes, big faint out-of-focus flakes and a few slowly turning crystal snowflakes, all drawn on one canvas) and a Santa hat on the "C" of the logo. The site's own background (`app/components/Background.tsx`, with its orange sparkles) stays unchanged under it: the owner asked for the snow on top of the screen, not replacing the background. The owner turned down string lights under the header as looking cheap; keep the look premium. Code: `app/lib/holiday-theme.ts` (the on/off switch and dates), `app/components/HolidayDecor.tsx`, `.holiday-hat` at the end of `app/globals.css` (sized in em so it scales with the logo), the `HolidayHat` in the two logos in `app/components/Navbar.tsx` and `HolidayDecor` in `app/layout.tsx`.
- Performance on Android phones is a requirement. The first version (about 90 animated DOM elements with CSS blur) lagged on Android in December 2026. Keep the snow as ONE `<canvas>` with `requestAnimationFrame`: sprites drawn once and copied with `drawImage`, no CSS `filter`/blur or per-frame gradients, no per-flake DOM elements, fewer flakes on phones and low-end devices, capped canvas resolution, 30 fps on phones, stopped while the tab is hidden, and a still frame for reduced motion. Check a change on a real mid-range Android phone before it goes live.
- To turn it off, set `HOLIDAY_THEME.enabled` to `false`. It also turns itself off after `endsAt` (January 7) without a deploy. To reuse it next year, change the dates. Don't delete the files to turn it off.
- Keep it browser-only and static: it runs after the page loads, so the server HTML, caching and bots are unchanged and it costs no Vercel server time. No server-side date checks, no new API, no images through Vercel's optimizer.
- The snow falls over the content (owner's choice, Dec 20 2026) at `z-[40]`: above the page and its sticky bars, below the phone header (z-50), the iPhone install banner (z-[45]) and popups/modals (z-[70] and up). It must keep `pointer-events: none` so every tap, the mobile Filter button, back-to-top and the music player still work through it. Keep the flakes soft and see-through so text stays readable. The mobile logo uses `overflow-x: clip` (not `truncate`) so the hat isn't cut off; keep that if you touch the header. Not shown on `/admin`.
- The Android app is native (Kotlin/Compose on `codex/android-beta`) and does not show the website's screens, so this theme does not reach the app by itself. Any holiday look in the app is a separate change in the Android code and needs a new app build. Any website change here must still not break the app (see "The Android app uses this site too").

## App-only discount (20% off in the Android app)

- The owner's promotion: customers who order from the Android app get 20% off every order. Switch and settings: `APP_PROMO` in `app/lib/app-promo.ts` (`enabled` is the on/off switch). It was turned on Dec 21 2026, after app build 32 went live on Google Play and the owner said yes. Turning it off or changing the percent needs the owner's OK, and the Android app reads the same values from `/api/app-promo`.
- The discount is decided on the server in `app/api/orders/route.ts`, never in the browser, so the website can't give itself the app price. The app identifies itself with the header `X-CD-Client: android/<versionCode>`; only builds at or above `APP_PROMO.minVersionCode` (32) get it, because older builds don't show it and would hit the "prices changed" check. It's a light check, not a lock (the header can be copied); the owner accepted that.
- Items only, never the $5 delivery fee. It does not stack with a promo code: the customer gets whichever saves more, and the order's promo code is saved as `APP20` when the app discount wins. The app must use exactly the same rule and rounding (cents, rounded) so its shown total matches `expectedTotalUSD`.
- The app reads `/api/app-promo` (static, built at deploy time, no server time per request) to know whether the promotion is on. Keep its fields; adding fields is fine.
- The website announces it with `app/components/AndroidAppBanner.tsx`: Android only (including inside WhatsApp, Instagram, Facebook and TikTok, owner's request), never iPhone or desktop, browser-only after load (static pages, bots never see it), top of the screen under the header, closable for 7 days, hidden on checkout/sign-in/admin. It only shows while `APP_PROMO.enabled` is true. Never promise the app discount on iPhone: there is no iPhone app.

## Never block AI crawlers or AI assistants

- Most of the shop's customers find it through AI recommendations (the owner estimates 90 to 95%). Never block AI crawlers, AI search bots or AI assistants, such as GPTBot, ChatGPT-User, OAI-SearchBot, PerplexityBot, ClaudeBot, Claude-User, Google-Extended, Applebot-Extended and Amazonbot.
- This covers `app/robots.ts`, the middleware in `proxy.ts`, Vercel firewall or bot-protection rules, and anything else that would refuse, challenge or slow them down. Keep product pages and `/api/img` open to them.
- To save free-plan usage, make pages cheaper to serve (caching, the middleware matcher), never turn bots away. Only the owner can change this rule.
- The one exception: SEO tool crawlers (AhrefsBot, SemrushBot, MJ12bot from Majestic, rogerbot and dotbot from Moz) are disallowed in `app/robots.ts` at the owner's request, so competitors can't use those tools to map the shop. Don't add any other bot to that list, and don't move the block into middleware or the firewall. Search engines (Google, Bing, Apple), link previews (WhatsApp, Facebook), Meta's crawler and the Internet Archive stay allowed.

See DECISIONS.md for the full history of these decisions.

## Custom products page (`/custom`)

- `/custom` (`app/custom/`) shows the owner's custom pieces and is the landing page for the Meta ads ("Keep them close" posters). It covers every kind of custom print, not only figurines. Don't rename the route without the owner's OK, because ads link to it.
- The owner wants all of his product photos shown, not a selection. Every piece and every enlarged photo offers both ways to order: the site's own form (`openCustomRequest`, photo upload) and WhatsApp. Keep both.
- It uses the shop's own dark theme (owner's choice, Dec 26 2026: he turned down a beige page copying the ads). Phones come first: most visitors come from Meta ads. Check that nothing overflows at 320, 360 and 390 px, inside cards too: the main order buttons stack on phones for this reason.
- Each piece is one card with its photos in a swipe carousel, under category tabs. "All" starts with 8 cards and a "Show all" button, so the page stays short as pieces are added. Hidden cards stay in the HTML for search and AI bots. `/custom#cars` opens a tab and `/custom#<slug>` opens the page at a piece (WhatsApp messages use it).
- To add a piece, or a new tab, add it to `app/custom/pieces.ts` and put its photos in `public/custom-prints/` as `<slug>-<number>-<400|800|1600>.webp`. These files are cached for a year, so a replaced photo needs a new name. No photos of real clients, screenshots or other non-product files.
- The page is fully static: no database, API or image resizing. Keep it that way. No prices on it: the owner quotes after seeing the photo.
- The Android app is native and doesn't show this page. No route the app uses was changed for it.
