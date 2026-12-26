import type { Metadata } from "next";
import { SITE_URL } from "@/app/lib/site";

// Shop filters with their own link preview card (WhatsApp, Instagram, Facebook, X).
// The link is /shop?filter=featured: the same Shop page with the filter already picked. next.config.ts
// serves it from a page built once per filter, so a shared link costs no server time. Never read
// searchParams in the Shop page instead: that makes every visit run on the server.
// Images are ready-made files, 1200x630. A replacement needs a new file name: apps cache previews.
export const SHOP_SHARE_CARDS: Record<string, { title: string; description: string; image: string; alt: string }> = {
  featured: {
    title: "Featured 3D Prints",
    description: "Our hand-picked 3D printed keychains, props, desk pieces and gifts. Made in Lebanon, delivered to your door.",
    image: "/share/featured-2026-12.jpg",
    alt: "Featured 3D prints from Creative Dimensions",
  },
};

/** What follows /shop for a filter. Filters without a card use a hash, which also opens filtered. */
export function shopFilterSuffix(id: string) {
  if (id === "all") return "";
  return id in SHOP_SHARE_CARDS ? `?filter=${id}` : `#${id}`;
}

export function shopShareMetadata(id: string): Metadata {
  const card = SHOP_SHARE_CARDS[id];
  if (!card) return {};
  const url = `${SITE_URL}/shop${shopFilterSuffix(id)}`;
  const title = `${card.title} | Creative Dimensions`;
  const image = { url: card.image, width: 1200, height: 630, alt: card.alt };
  return {
    title: card.title,
    description: card.description,
    alternates: { canonical: url },
    openGraph: { title, description: card.description, url, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description: card.description, images: [card.image] },
  };
}
