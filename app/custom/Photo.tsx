"use client";

import Image from "next/image";

// Ready-made sizes from public/custom-prints, straight from the CDN: no resizing on the server.
const loader = ({ src, width }: { src: string; width: number }) =>
  `/custom-prints/${src}-${width <= 400 ? 400 : width <= 800 ? 800 : 1600}.webp`;

export default function Photo({
  slug,
  n,
  alt,
  sizes,
  className,
}: {
  slug: string;
  n: number;
  alt: string;
  sizes: string;
  className?: string;
}) {
  return <Image loader={loader} src={`${slug}-${n}`} alt={alt} width={1122} height={1402} sizes={sizes} className={className} />;
}
