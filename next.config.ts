import type { NextConfig } from "next";
import { GOOGLE_CALLBACK_PATH } from "./app/lib/supabase/google-navigation";
import { savedLinks } from "./app/data/links";
import { SHOP_SHARE_CARDS } from "./app/lib/shop-share";

// Our Supabase project (database, sign-in, storage). Read at build time; falls back to the live project.
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").origin;
  } catch {
    return "https://ypevaawhxhupjxjgkwdp.supabase.co";
  }
})();
const supabaseRealtime = supabaseOrigin.replace(/^http/, "ws");
// Cloudflare Turnstile bot check (password reset, reviews, custom requests).
const turnstile = "https://challenges.cloudflare.com";
// Product photos and models uploaded before Supabase storage was used.
const vercelBlob = "https://*.public.blob.vercel-storage.com https://blob.vercel-storage.com";
// Profile photos of customers who signed in with Google.
const googleAvatars = "https://lh3.googleusercontent.com";
// Lighting files for the 3D previews (custom quote, model customizer), loaded by @react-three/drei.
// raw.githack.com redirects to raw.githubusercontent.com. Data only: neither may run scripts.
const dreiAssets = "https://raw.githack.com https://raw.githubusercontent.com";
// The /links page shows each saved site's own favicon (Canva's redirects to its static host).
const linkFavicons = [
  ...new Set(savedLinks.map((link) => new URL(link.url).origin)),
  "https://static.canva.com",
].join(" ");
// The development server needs eval for fast refresh; production builds never get it.
const devEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

const contentSecurityPolicy = [
  // Anything not listed below may only come from our own site.
  "default-src 'self'",
  // Scripts: our own files, Next.js's inline start-up code, and the Turnstile bot check. Nothing else may run.
  `script-src 'self' 'unsafe-inline'${devEval} ${turnstile}`,
  // Where page code may send or fetch data: our site, Supabase (incl. live updates), 3D lighting files.
  `connect-src 'self' blob: ${supabaseOrigin} ${supabaseRealtime} ${dreiAssets}`,
  // Images: our site, local previews, Supabase/Vercel storage, Google profile photos, /links favicons.
  `img-src 'self' data: blob: ${supabaseOrigin} ${vercelBlob} ${googleAvatars} ${linkFavicons}`,
  // Audio/video: our site and Supabase storage.
  `media-src 'self' blob: ${supabaseOrigin}`,
  // Styles: our CSS plus inline styles set by React components.
  "style-src 'self' 'unsafe-inline'",
  // Fonts are bundled with the site by next/font.
  "font-src 'self' data:",
  // Only the Turnstile bot check may be shown inside a frame on our pages.
  `frame-src ${turnstile}`,
  // Background workers only from our site or created by our own code (3D model decoding).
  "worker-src 'self' blob:",
  // The web app manifest comes from our site.
  "manifest-src 'self'",
  // No other website may show our pages inside a frame (stops "clickjacking" on admin/checkout).
  "frame-ancestors 'none'",
  // Relative links cannot be pointed at another site by an injected <base> tag.
  "base-uri 'self'",
  // No Flash/Java-style plugins.
  "object-src 'none'",
  // Forms may only submit to our own site.
  "form-action 'self'",
  // Any http:// resource is fetched over https:// instead.
  "upgrade-insecure-requests",
].join("; ");

// Sent with every response.
const securityHeaders = [
  // No other website may show our pages inside a frame (stops "clickjacking" on admin/checkout).
  { key: "X-Frame-Options", value: "DENY" },
  // Which sites the browser may load scripts, data and images from: blocks injected scripts and
  // stops page code from sending the signed-in session to unknown servers.
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Browsers must use https for this site and its subdomains for the next two years.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  // Browsers must trust the declared file type and not guess.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites only learn our domain, never the full page address.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The shop never needs these device features.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  async rewrites() {
    return {
      // Shared shop filters: the same address style as /shop, but each with its own preview card.
      beforeFiles: Object.keys(SHOP_SHARE_CARDS).map((filter) => ({
        source: "/shop",
        has: [{ type: "query" as const, key: "filter", value: filter }],
        destination: `/shop/filter/${filter}`,
      })),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/custom-order", destination: "/?custom-order=1", permanent: false },
      {
        source: "/shop/christmas/photo-ornament",
        destination: "/shop/christmas/personalised-photo-ornament",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      {
        source: GOOGLE_CALLBACK_PATH,
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/catalog-variants/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Photos on /custom. A replaced photo needs a new file name (see AGENTS.md).
      {
        source: "/custom-prints/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Contact card from /info: phones open "Add contact" only with the vCard type.
      {
        source: "/creative-dimensions.vcf",
        headers: [{ key: "Content-Type", value: "text/vcard; charset=utf-8" }],
      },
    ];
  },
  images: {
    // Vercel Image Optimization is not used: its free plan allows only 5,000 resized copies a month,
    // and once that ran out every uncached photo failed to load. Our loader serves bundled copies
    // directly and uses /api/img for photos added after the bundle was generated.
    loader: "custom",
    loaderFile: "./app/lib/image-loader.ts",
    // Keep srcsets to the widths /api/img actually makes.
    deviceSizes: [400, 800, 1600],
    imageSizes: [160],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ypevaawhxhupjxjgkwdp.supabase.co",
      },
      {
        protocol: "https",
        hostname: "**.public.blob.vercel-storage.com",
      },
      {
        protocol: "https",
        hostname: "blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
