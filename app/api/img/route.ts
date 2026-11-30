import { VARIANT_WIDTHS, parseVariantSource } from "@/app/lib/image-variants";

// Compatibility for image URLs already published in storefront pages and feeds.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const width = Number(url.searchParams.get("w"));
  const source = parseVariantSource(url.searchParams.get("src") ?? "");
  if (!source || !(VARIANT_WIDTHS as readonly number[]).includes(width)) {
    return new Response("Unsupported image request", { status: 400 });
  }
  return new Response(null, {
    status: 307,
    headers: { Location: source.sourceUrl, "Cache-Control": "public, max-age=300" },
  });
}
