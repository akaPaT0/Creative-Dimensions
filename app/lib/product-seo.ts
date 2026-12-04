import type { Metadata } from "next";
import type { Product } from "@/app/data/products";
import { parseVariantSource } from "@/app/lib/image-variants";
import { SITE_URL } from "@/app/lib/site";
import { getStaticCatalogImage } from "@/app/lib/static-catalog-images";

import { slugify } from "./product-url";
export { slugify } from "./product-url";

export const CATEGORY_LABELS: Record<string, string> = {
  christmas: "Christmas",
  halloween: "Halloween",
  keychains: "Keychains",
  "desk-add-ons": "Desk Add-ons",
  accessories: "Everyday Accessories",
  fanboys: "Collectibles & Fan Prints",
  "new-arrivals": "New Arrivals",
  tools: "Tools & Utilities",
};

export function getProductImages(p: Product): string[] {
  if (Array.isArray(p.images) && p.images.length) return p.images;
  if (typeof p.image === "string" && p.image) return [p.image];
  if (p.category && p.slug) return [`/products/${p.category}/${slugify(p.slug)}-1.jpg`];
  return ["/products/placeholder.jpg"];
}

export function getPublicProductImageUrls(p: Product): string[] {
  return getProductImages(p).map((image) => {
    const source = parseVariantSource(image);
    const bundled = source && getStaticCatalogImage(source.key, 1600);
    if (bundled) return `${SITE_URL}${bundled}`;
    return image.startsWith("http") ? image : `${SITE_URL}${image}`;
  });
}

export function buildProductMetadata(p: Product, category: string): Metadata {
  const categoryLabel = CATEGORY_LABELS[category] || "3D Prints";
  const title = `${p.name} | Creative Dimensions Lebanon`;
  const customDesc =
    typeof p.description === "string" && p.description.trim() ? p.description.trim() : "";
  const suffix = " Made to order by Creative Dimensions in Lebanon.";
  const maxCustom = Math.max(40, 155 - suffix.length);
  const desc = customDesc
    ? `${customDesc.slice(0, maxCustom).trim()}${customDesc.length > maxCustom ? "…" : ""}${suffix}`
    : `${p.name}, a made-to-order 3D printed ${categoryLabel.toLowerCase()} from Creative Dimensions in Lebanon. Delivery available across Lebanon.`;
  const cleanSlug = slugify(p.slug);
  const url = `${SITE_URL}/shop/${category}/${encodeURIComponent(cleanSlug)}`;
  const images = getPublicProductImageUrls(p);

  return {
    title,
    description: desc,
    keywords: [
      p.name,
      `${p.name} 3D print`,
      `${categoryLabel} Lebanon`,
      "3D printing Lebanon",
      "Creative Dimensions",
      "custom 3D prints",
      "buy 3D printed products Lebanon",
      "3D printed gifts Lebanon",
    ],
    alternates: { canonical: url },
    openGraph: {
      title,
      description: desc,
      url,
      siteName: "Creative Dimensions",
      type: "website",
      images: images.map((imgUrl) => ({
        url: imgUrl,
        width: 1200,
        height: 630,
        alt: `${p.name} 3D Printed in Lebanon`,
      })),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: desc,
      images: [images[0] || `${SITE_URL}/products/placeholder.jpg`],
    },
  };
}

export function buildProductJsonLd(p: Product, category: string) {
  const categoryLabel = CATEGORY_LABELS[category] || "3D Prints";
  const cleanSlug = slugify(p.slug);
  const productUrl = `${SITE_URL}/shop/${category}/${encodeURIComponent(cleanSlug)}`;
  const productImages = getPublicProductImageUrls(p);
  const hasPrice = typeof p.priceUSD === "number" && Number.isFinite(p.priceUSD) && p.priceUSD > 0;
  const priceValue = hasPrice ? Number(p.priceUSD).toFixed(2) : null;

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description || `${p.name} 3D printed with premium quality in Lebanon.`,
    image: productImages,
    sku: p.id || cleanSlug,
    mpn: p.id || cleanSlug,
    category: categoryLabel,
    url: productUrl,
    mainEntityOfPage: productUrl,
    brand: {
      "@type": "Brand",
      name: "Creative Dimensions",
    },
    ...(hasPrice
      ? {
          offers: {
            "@type": "Offer",
            url: productUrl,
            priceCurrency: "USD",
            price: priceValue,
            priceValidUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
            availability: p.available === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
            itemCondition: "https://schema.org/NewCondition",
            seller: {
              "@type": "Organization",
              name: "Creative Dimensions",
              url: SITE_URL,
              logo: `${SITE_URL}/icon.png`,
            },
            hasMerchantReturnPolicy: {
              "@type": "MerchantReturnPolicy",
              applicableCountry: "LB",
              returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
            },
            shippingDetails: {
              "@type": "OfferShippingDetails",
              shippingRate: {
                "@type": "MonetaryAmount",
                value: "5.00",
                currency: "USD",
              },
              shippingDestination: {
                "@type": "DefinedRegion",
                addressCountry: "LB",
              },
              deliveryTime: {
                "@type": "ShippingDeliveryTime",
                businessDays: {
                  "@type": "OpeningHoursSpecification",
                  dayOfWeek: [
                    "https://schema.org/Monday",
                    "https://schema.org/Tuesday",
                    "https://schema.org/Wednesday",
                    "https://schema.org/Thursday",
                    "https://schema.org/Friday",
                    "https://schema.org/Saturday",
                  ],
                },
                handlingTime: {
                  "@type": "QuantitativeValue",
                  minValue: 1,
                  maxValue: 7,
                  unitCode: "DAY",
                },
                transitTime: {
                  "@type": "QuantitativeValue",
                  minValue: 1,
                  maxValue: 3,
                  unitCode: "DAY",
                },
              },
            },
          },
        }
      : {}),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Shop",
        item: `${SITE_URL}/shop`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: categoryLabel,
        item: `${SITE_URL}/shop/${category}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: p.name,
        item: productUrl,
      },
    ],
  };

  return { productSchema, breadcrumbSchema };
}
