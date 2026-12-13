import "server-only";
import { supabaseAdmin } from "./admin";
import { reviewPhotoLinks } from "../review-photos";
import { displayName, type AdminReview, type PublicReview, type ReviewInput, type ReviewStatus } from "../reviews";

const TABLE = "cd_reviews";
const PUBLIC_FIELDS = "id,name,rating,comment,product,created_at";

type Row = {
  id: string;
  name: string;
  rating: number;
  comment: string;
  product: string;
  order_ref: string;
  status: ReviewStatus;
  created_at: string;
  approved_at: string | null;
  photo_count?: number;
};

function toAdmin(row: Row): AdminReview {
  return {
    id: row.id,
    name: row.name,
    rating: row.rating,
    comment: row.comment,
    product: row.product,
    orderRef: row.order_ref,
    status: row.status,
    createdAt: row.created_at,
    approvedAt: row.approved_at,
    photos: reviewPhotoLinks(row.id, row.photo_count, true),
  };
}

export async function insertReview(review: ReviewInput, photoUpload?: { id: string; count: number }) {
  const { error } = await supabaseAdmin.from(TABLE).insert({
    name: review.name,
    rating: review.rating,
    comment: review.comment,
    product: review.product,
    order_ref: review.orderRef,
    ...(photoUpload && { id: photoUpload.id, photo_count: photoUpload.count }),
  });
  if (error) {
    console.error("Review insert failed:", error);
    throw new Error("Could not save your review. Please try again.");
  }
}

export async function fetchApprovedReviews(limit: number): Promise<PublicReview[]> {
  const fetchRows = (fields: string) => supabaseAdmin
    .from(TABLE)
    .select(fields)
    .eq("status", "approved")
    .order("approved_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  const first = await fetchRows(PUBLIC_FIELDS + ",photo_count");
  // Legacy text reviews remain available before applying the additive migration.
  const { data, error } = first.error?.code === "42703" ? await fetchRows(PUBLIC_FIELDS) : first;
  if (error) throw error;
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    id: row.id,
    name: displayName(row.name),
    rating: row.rating,
    comment: row.comment,
    product: row.product,
    createdAt: row.created_at,
    photos: reviewPhotoLinks(row.id, row.photo_count),
  }));
}

/** Approved reviews only, with surnames shortened. The storefront can render without the reviews service. */
export async function loadApprovedReviews(limit = 60): Promise<PublicReview[]> {
  try {
    return await fetchApprovedReviews(limit);
  } catch (error) {
    console.error("Loading reviews failed:", error);
    return [];
  }
}

export async function loadAllReviews(): Promise<AdminReview[]> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Reviews are temporarily unavailable. Please try again.");
  return ((data ?? []) as Row[]).map(toAdmin);
}

export async function setReviewStatus(id: string, status: ReviewStatus, previous?: ReviewStatus) {
  let query = supabaseAdmin.from(TABLE)
    .update({ status, approved_at: status === "approved" ? new Date().toISOString() : null })
    .eq("id", id);
  if (previous) query = query.eq("status", previous);
  const { data, error } = await query.select("*").maybeSingle();
  if (error) throw new Error("Could not update the review. Please try again.");
  return data ? toAdmin(data as Row) : null;
}

export async function deleteReview(id: string) {
  const { data, error } = await supabaseAdmin.from(TABLE).delete().eq("id", id).select("id");
  if (error) throw new Error("Could not delete the review. Please try again.");
  return Boolean(data?.length);
}
