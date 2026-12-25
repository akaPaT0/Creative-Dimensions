import type { MetadataRoute } from "next";
import { getProducts } from "@/app/lib/products-db";
import { SITE_URL } from "@/app/lib/site";
import { slugify, getPublicProductImageUrls } from "@/app/lib/product-seo";

const PRODUCT_CATEGORIES = new Set([
  "christmas",
  "halloween",
  "keychains",
  "accessories",
  "desk-add-ons",
  "fanboys",
]);

// Generate the sitemap from the current catalog rather than serving a cached
// XML snapshot. getProducts keeps its existing short-lived data cache.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Core Pages
  const coreRoutes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/shop/christmas`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/halloween`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/`,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/shop`,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/custom`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/shop/keychains`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/accessories`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/desk-add-ons`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/fanboys`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/new-arrivals`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/shop/tools`,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/reviews`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/about`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/contact`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  // Dynamic Product Pages
  const products = await getProducts().catch(() => []);
  const productRoutes: MetadataRoute.Sitemap = products
    .filter((p) => p?.category && p?.slug && PRODUCT_CATEGORIES.has(p.category))
    .map((p) => {
      const cleanSlug = slugify(p.slug);
      const images = getPublicProductImageUrls(p);

      return {
        url: `${SITE_URL}/shop/${encodeURIComponent(p.category)}/${encodeURIComponent(cleanSlug)}`,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        images: images.length ? images : undefined,
      };
    });

  const unique = new Map<string, MetadataRoute.Sitemap[number]>();
  [...coreRoutes, ...productRoutes].forEach((entry) => {
    unique.set(entry.url, entry);
  });

  return Array.from(unique.values());
}
