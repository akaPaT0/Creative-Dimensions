import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { requireSupabaseUser } from "@/app/lib/supabase/auth-server";
import { uploadPublicAsset } from "@/app/lib/supabase/storage";
import { enforceRateLimits } from "@/app/lib/security/rate-limiter";
import { readBoundedBody } from "@/app/lib/security/request-body";

export const runtime = "nodejs";
const MAX_BYTES = 400 * 1024;

export async function POST(req: Request) {
  const auth = await requireSupabaseUser(req);
  if ("response" in auth) return auth.response;
  const limit = await enforceRateLimits(["avatar:hour", auth.userId, 6, 3600]);
  if (limit) return limit;

  const contentType = req.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
  const input = await readBoundedBody(req, MAX_BYTES + 8 * 1024).catch(() => null);
  if (!input) return NextResponse.json({ error: "That photo is too large." }, { status: 413 });
  const form = await new Response(input, { headers: { "Content-Type": contentType } }).formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Choose a photo up to 400 KB." }, { status: 400 });
  }

  let bytes: Uint8Array;
  try {
    const image = sharp(await file.arrayBuffer().then(Buffer.from), { limitInputPixels: 4_000_000 });
    const { format } = await image.metadata();
    if (!format || !["webp", "jpeg", "png"].includes(format)) throw new Error("Unsupported image");
    bytes = await image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    if (bytes.length > MAX_BYTES) throw new Error("Image exceeded size budget");
  } catch {
    return NextResponse.json({ error: "Use a valid JPG, PNG or WebP photo." }, { status: 400 });
  }

  try {
    const url = await uploadPublicAsset({
      path: `avatars/${auth.userId}/current.webp`,
      bytes,
      contentType: "image/webp",
      upsert: true,
    });
    return NextResponse.json({ url: `${url}?v=${randomUUID()}` });
  } catch {
    console.error("Avatar upload failed");
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
