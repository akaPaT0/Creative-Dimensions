import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { reviewPhotoResponse } from "@/app/lib/supabase/review-photo-store";

type PhotoRoute = { params: Promise<{ id: string; slot: string; variant: string }> };

export async function GET(request: Request, { params }: PhotoRoute) {
  const admin = await requireSupabaseAdmin(request);
  if ("response" in admin) return admin.response;
  return reviewPhotoResponse(await params, true);
}
