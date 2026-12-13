import { after, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { deleteReview, loadAllReviews, setReviewStatus } from "@/app/lib/supabase/review-store";
import { cleanUpReviewPhotos } from "@/app/lib/supabase/review-photo-store";
import type { ReviewStatus } from "@/app/lib/reviews";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

const statuses = ["pending", "approved", "hidden"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refreshPublicPages() {
  revalidatePath("/");
  revalidatePath("/reviews");
}

export async function GET(req: Request) {
  try {
    const admin = await requireSupabaseAdmin(req);
    if ("response" in admin) return admin.response;
    after(() => cleanUpReviewPhotos());
    return json({ reviews: await loadAllReviews() });
  } catch (error) {
    console.error("Admin reviews request failed:", error);
    return json({ error: error instanceof Error ? error.message : "Reviews are temporarily unavailable." }, 503);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireSupabaseAdmin(req);
    if ("response" in admin) return admin.response;
    const body = (await req.json().catch(() => null)) as { id?: string; status?: string; previous?: ReviewStatus } | null;
    const id = typeof body?.id === "string" ? body.id : "";
    const status = body?.status as ReviewStatus;
    if (!UUID.test(id)) return json({ error: "Review id is required" }, 400);
    const previous = body?.previous;
    if (!statuses.includes(status) || (previous !== undefined && !statuses.includes(previous))) {
      return json({ error: "Invalid status" }, 400);
    }
    const review = await setReviewStatus(id, status, previous);
    if (!review) return json({ error: "Review changed. Refresh and try again." }, 409);
    if (status === "hidden") after(() => cleanUpReviewPhotos(id));
    refreshPublicPages();
    return json({ ok: true, review });
  } catch (error) {
    console.error("Admin reviews request failed:", error);
    return json({ error: error instanceof Error ? error.message : "Reviews are temporarily unavailable." }, 503);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireSupabaseAdmin(req);
    if ("response" in admin) return admin.response;
    const body = (await req.json().catch(() => null)) as { id?: string } | null;
    const id = typeof body?.id === "string" ? body.id : "";
    if (!UUID.test(id)) return json({ error: "Review id is required" }, 400);
    if (!(await deleteReview(id))) return json({ error: "Review not found" }, 404);
    after(() => cleanUpReviewPhotos(id));
    refreshPublicPages();
    return json({ ok: true });
  } catch (error) {
    console.error("Admin reviews request failed:", error);
    return json({ error: error instanceof Error ? error.message : "Reviews are temporarily unavailable." }, 503);
  }
}
