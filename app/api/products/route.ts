import { NextResponse } from "next/server";
import { getProducts } from "@/app/lib/products-db";

// Built once and served from the CDN like the shop pages. Admin saves clear the
// "products" tag, which rebuilds it straight away, so the Android app sees edits
// at once and repeat requests cost no server time. Don't add an s-maxage header:
// that copy ignores Admin saves (edits took 5 to 35 minutes to reach the app).
export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET() {
  // A failed read must throw: Next.js then keeps the last good copy. Returning
  // an error response here would be cached in its place.
  return NextResponse.json({ ok: true, products: await getProducts() });
}
