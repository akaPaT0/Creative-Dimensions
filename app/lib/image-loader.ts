"use client";

import { parseVariantSource, pickVariantWidth } from "@/app/lib/image-variants";
import { getStaticCatalogImage } from "@/app/lib/static-catalog-images";

// Bundled photos go to the CDN. Unbundled photos use their original URLs.
export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const source = parseVariantSource(src);
  if (!source) return src;

  const variantWidth = pickVariantWidth(width);
  return getStaticCatalogImage(source.key, variantWidth)
    ?? src;
}
