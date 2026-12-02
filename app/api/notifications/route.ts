import { after, NextResponse } from "next/server";
import { purgeNotifications } from "@/app/lib/notify";
import { parseInboxQuery } from "@/app/lib/notify/contract";
import { notificationError, notificationUnavailable } from "@/app/lib/notify/http";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { requireSupabaseUser } from "@/app/lib/supabase/auth-server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const auth = await requireSupabaseUser(req);
    if ("response" in auth) return auth.response;
    const page = parseInboxQuery(new URL(req.url).searchParams);
    if (!page) return notificationError(400, "Invalid inbox pagination.");

    const table = supabaseAdmin.from("cd_notifications");
    let items = table.select("id,kind,title,body,url,image_url,data,created_at,read_at")
      .eq("user_id", auth.userId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(page.limit);
    if (page.before) items = items.lt("created_at", page.before);
    const [list, unread] = await Promise.all([
      items,
      table.select("id", { count: "exact", head: true }).eq("user_id", auth.userId).is("read_at", null),
    ]);
    if (list.error || unread.error) throw list.error ?? unread.error;
    if (Math.random() < 0.01) after(purgeNotifications);
    return NextResponse.json(
      { items: list.data, unread: unread.count ?? 0 },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return notificationUnavailable("inbox", error);
  }
}
