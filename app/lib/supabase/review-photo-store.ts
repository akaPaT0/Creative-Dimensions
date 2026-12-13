import "server-only";
import type { prepareReviewPhoto } from "../review-photo-processing";
import { REVIEW_PHOTOS, type ReviewPhotoSize } from "../review-photos";
import { supabaseAdmin } from "./admin";

const CLEANUP = "cd_review_photo_cleanup";
const bucket = supabaseAdmin.storage.from("cd-review-photos");
const variants = ["thumb", "full"] as const;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type PreparedPhoto = Awaited<ReturnType<typeof prepareReviewPhoto>>;

function objectPath(id: string, slot: number, variant: ReviewPhotoSize) {
  return id + "/" + slot + "-" + variant + ".webp";
}

export async function uploadReviewPhotos(id: string, photos: PreparedPhoto[]) {
  const { error } = await supabaseAdmin.from(CLEANUP).insert({
    review_id: id,
    available_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  if (error) throw error;

  try {
    for (const [slot, photo] of photos.entries()) {
      for (const variant of variants) {
        const { error: uploadError } = await bucket.upload(objectPath(id, slot, variant), photo[variant], {
          contentType: "image/webp",
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }
    }
  } catch (error) {
    // No review insert was attempted. Clean up now and retain the reservation if Storage is down.
    try {
      await purgeReviewPhotoObjects(id);
    } catch (cleanupError) {
      console.error("Review photo cleanup deferred:", cleanupError);
    }
    throw error;
  }
}

async function purgeReviewPhotoObjects(id: string) {
  const paths = Array.from({ length: REVIEW_PHOTOS.count }, (_, slot) =>
    variants.map((variant) => objectPath(id, slot, variant)),
  ).flat();
  const { error } = await bucket.remove(paths);
  if (error) throw error;
  const result = await supabaseAdmin.from(CLEANUP).delete().eq("review_id", id);
  if (result.error) throw result.error;
}

export async function cleanUpReviewPhotos(id?: string) {
  try {
    let query = supabaseAdmin.from(CLEANUP).select("review_id").lte("available_at", new Date().toISOString())
      .order("available_at").limit(12);
    if (id) query = query.eq("review_id", id);
    const { data, error } = await query;
    if (error?.code === "42P01" || error?.code === "PGRST205") return; // Pre-migration website.
    if (error) throw error;
    for (const { review_id } of data ?? []) {
      await purgeReviewPhotoObjects(review_id).catch((err) => console.error("Review photo cleanup deferred:", err));
    }
  } catch (error) {
    console.error("Review photo cleanup check failed:", error);
  }
}

const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function reviewPhotoResponse(
  { id, slot, variant }: { id: string; slot: string; variant: string },
  admin = false,
) {
  const missing = () => new Response(null, { status: 404, headers: noStore });
  if (!idPattern.test(id) || !/^[0-2]$/.test(slot) || (variant !== "thumb" && variant !== "full")) {
    return missing();
  }

  let query = supabaseAdmin.from("cd_reviews").select("photo_count").eq("id", id).gt("photo_count", Number(slot));
  if (!admin) query = query.eq("status", "approved");
  const { data, error } = await query.maybeSingle();
  if (error && error.code !== "42703") {
    console.error("Review photo lookup failed:", error);
    return new Response(null, { status: 503, headers: noStore });
  }
  if (!data) return missing();

  const path = objectPath(id, Number(slot), variant);
  const result = await bucket.download(path);
  if (result.error || !result.data) return missing();

  return new Response(result.data, {
    headers: { ...noStore, "Content-Type": "image/webp" },
  });
}
