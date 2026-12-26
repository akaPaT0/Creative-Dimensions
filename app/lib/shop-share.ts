import type { Metadata } from "next";
import { SITE_URL } from "./site";

// Shop filters with their own link preview card (WhatsApp, Instagram, Facebook, X).
// The link is /shop?filter=featured: the same Shop page with the filter already picked. next.config.ts
// serves it from a page built once per filter, so a shared link costs no server time. Never read
// searchParams in the Shop page instead: that makes every visit run on the server.
// Images are ready-made files, 1200x630. A replacement needs a new file name: apps cache previews.
export const SHOP_SHARE_CARDS: Record<string, { title: string; description: string; image: string; alt: string }> = {
  featured: {
    title: "Featured 3D Prints",
    description: "Our hand-picked 3D printed keychains, props, desk pieces and gifts. Made in Lebanon, delivered to your door.",
    image: "/share/featured-2026-12b.jpg",
    alt: "Featured 3D prints from Creative Dimensions",
  },
  christmas: {
    title: "Christmas 3D Prints",
    description: "Christmas ornaments, decor, bowls and personalised gifts, 3D printed in Lebanon and delivered to your door.",
    image: "/share/christmas-2026-12b.jpg",
    alt: "Christmas 3D Prints from Creative Dimensions",
  },
  halloween: {
    title: "Halloween 3D Prints",
    description: "Candy bowls, lanterns and spooky decor, 3D printed in Lebanon and delivered to your door.",
    image: "/share/halloween-2026-12b.jpg",
    alt: "Halloween 3D Prints from Creative Dimensions",
  },
  keychains: {
    title: "3D Printed Keychains",
    description: "Car, character and fidget keychains, 3D printed in Lebanon and delivered to your door.",
    image: "/share/keychains-2026-12b.jpg",
    alt: "3D Printed Keychains from Creative Dimensions",
  },
  "desk-add-ons": {
    title: "3D Printed Desk Add-Ons",
    description: "QR payment stands, note holders and business card holders, 3D printed in Lebanon and delivered to your door.",
    image: "/share/desk-add-ons-2026-12b.jpg",
    alt: "3D Printed Desk Add-Ons from Creative Dimensions",
  },
  accessories: {
    title: "3D Printed Accessories",
    description: "Lighter covers and everyday accessories, 3D printed in Lebanon and delivered to your door.",
    image: "/share/accessories-2026-12b.jpg",
    alt: "3D Printed Accessories from Creative Dimensions",
  },
  fanboys: {
    title: "Fanboys & Gaming 3D Prints",
    description: "Props, keychains and collectibles from the films and games you love, 3D printed in Lebanon.",
    image: "/share/fanboys-2026-12b.jpg",
    alt: "Fanboys & Gaming 3D Prints from Creative Dimensions",
  },
  tools: {
    title: "3D Printed Tools",
    description: "Handy everyday tools, 3D printed in Lebanon and delivered to your door.",
    image: "/share/tools-2026-12b.jpg",
    alt: "3D Printed Tools from Creative Dimensions",
  },
  "new-arrivals": {
    title: "New 3D Prints",
    description: "The latest designs from Creative Dimensions, 3D printed in Lebanon and delivered to your door.",
    image: "/share/new-arrivals-2026-12b.jpg",
    alt: "New 3D Prints from Creative Dimensions",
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
