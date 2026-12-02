import { parseReadRequest } from "@/app/lib/notify/contract";
import { notificationBody, notificationError, notificationUnavailable } from "@/app/lib/notify/http";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { requireSupabaseUser } from "@/app/lib/supabase/auth-server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const auth = await requireSupabaseUser(req);
    if ("response" in auth) return auth.response;
    const read = parseReadRequest(await notificationBody(req));
    if (!read) return notificationError(400, "Provide notification IDs or mark all as read.");
    let query = supabaseAdmin.from("cd_notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", auth.userId).is("read_at", null);
    if ("ids" in read) query = query.in("id", read.ids);
    const { error } = await query;
    if (error) throw error;
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return notificationUnavailable("mark read", error);
  }
}
