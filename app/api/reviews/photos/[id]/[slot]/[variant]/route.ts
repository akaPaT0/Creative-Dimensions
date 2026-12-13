import { reviewPhotoResponse } from "@/app/lib/supabase/review-photo-store";

type PhotoRoute = { params: Promise<{ id: string; slot: string; variant: string }> };

export async function GET(_request: Request, { params }: PhotoRoute) {
  return reviewPhotoResponse(await params);
}
