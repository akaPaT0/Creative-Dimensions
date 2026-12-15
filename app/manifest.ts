import type { MetadataRoute } from "next";

// Web app manifest: lets customers add the shop to their phone's home screen and open it
// full screen like an app (iPhone: Safari > Share > Add to Home Screen). This is the free
// alternative to an App Store app. It is built once at deploy time (no server work per visit).
// Keep the icons opaque: iPhone fills see-through corners with black. See AGENTS.md.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Creative Dimensions",
    short_name: "Creative Dimensions",
    description: "Custom 3D printed products, keychains, figurines and custom requests in Lebanon.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0D0D0D",
    theme_color: "#0D0D0D",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
