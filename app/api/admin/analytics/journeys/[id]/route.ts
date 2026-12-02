import {
  analyticsRoute,
  check,
  num,
  orderItems,
  ordersByIds,
  SESSION_LIST_COLS,
  T,
  type SessionRow,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One session: its visitor, all of that visitor's sessions, the step-by-step event timeline and its orders.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return analyticsRoute(req, async () => {
    if (!UUID.test(id)) return { found: false };
    const { data: session, error } = await supabaseAdmin.from(T.sessions).select(SESSION_LIST_COLS).eq("id", id).maybeSingle();
    check(error);
    if (!session) return { found: false };
    const s = session as unknown as SessionRow;

    const [visitorRes, sessionsRes, eventsRes] = await Promise.all([
      supabaseAdmin
        .from(T.visitors)
        .select("id, first_seen, last_seen, first_source, first_medium, first_referrer, first_landing, first_share_code, user_id, platform, country, city, device, os, browser, session_count, order_count")
        .eq("id", s.visitor_id)
        .maybeSingle(),
      supabaseAdmin
        .from(T.sessions)
        .select("id, started_at, last_at, source, medium, ai_source, share_code, platform, page_count, event_count, ordered, order_ids, landing_path")
        .eq("visitor_id", s.visitor_id)
        .order("started_at", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from(T.events)
        .select("id, at, type, path, product_slug, category, props")
        .eq("session_id", id)
        .order("at", { ascending: true })
        .order("id", { ascending: true })
        .limit(500),
    ]);
    check(visitorRes.error);
    check(sessionsRes.error);
    check(eventsRes.error);

    const orders = await ordersByIds(s.order_ids ?? []);
    return {
      found: true,
      session: s,
      visitor: visitorRes.data,
      visitorSessions: sessionsRes.data ?? [],
      events: eventsRes.data ?? [],
      eventsTruncated: (eventsRes.data?.length ?? 0) >= 500,
      orders: [...orders.values()].map((o) => ({
        id: o.id,
        orderNumber: o.order_number,
        status: o.status,
        createdAt: o.created_at,
        totalUSD: num(o.total_usd),
        items: orderItems(o),
      })),
    };
  });
}
