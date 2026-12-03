import {
  analyticsRoute,
  applySessionFilters,
  check,
  dayFormatter,
  daysInRange,
  fetchAll,
  isCountedOrder,
  num,
  ordersByIds,
  rate,
  sessionsInRange,
  T,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

// Overview: visitors, sessions, new vs returning, orders, conversion, revenue, daily chart, web vs app.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const { rows: all, truncated } = await sessionsInRange(
      p,
      "id, visitor_id, started_at, platform, ordered, order_ids, bot_suspect"
    );
    const sessions = all.filter((s) => !s.bot_suspect);
    const botSessions = all.length - sessions.length;

    // Visitors first seen inside the range are "new"; everyone else is returning.
    const { rows: newVisitors } = await fetchAll<{ id: string }>(
      () => supabaseAdmin.from(T.visitors).select("id").gte("first_seen", p.from).lt("first_seen", p.to).order("id"),
      20000
    );
    const newIds = new Set(newVisitors.map((v) => v.id));

    const visitorIds = new Set(sessions.map((s) => s.visitor_id));
    let newCount = 0;
    for (const id of visitorIds) if (newIds.has(id)) newCount++;

    const orderIds = sessions.flatMap((s) => s.order_ids ?? []);
    const orders = await ordersByIds(orderIds);
    const counted = [...orders.values()].filter(isCountedOrder);
    const revenue = counted.reduce((sum, o) => sum + num(o.total_usd), 0);
    const orderedSessions = sessions.filter((s) => s.ordered || (s.order_ids?.length ?? 0) > 0).length;

    // Daily chart in the admin's time zone.
    const dayOf = dayFormatter(p.tz);
    const days = daysInRange(p);
    const daily = new Map(days.map((d) => [d, { visitors: new Set<string>(), sessions: 0, orders: 0 }]));
    for (const s of sessions) {
      const d = daily.get(dayOf(s.started_at));
      if (!d) continue;
      d.visitors.add(s.visitor_id);
      d.sessions++;
    }
    for (const o of counted) {
      const d = daily.get(dayOf(o.created_at));
      if (d) d.orders++;
    }

    // Web vs app.
    const platforms = new Map<string, { sessions: number; visitors: Set<string>; orders: number }>();
    for (const s of sessions) {
      const key = s.platform || "web";
      const row = platforms.get(key) ?? { sessions: 0, visitors: new Set<string>(), orders: 0 };
      row.sessions++;
      row.visitors.add(s.visitor_id);
      row.orders += (s.order_ids ?? []).filter((id) => isCountedOrder(orders.get(id))).length;
      platforms.set(key, row);
    }

    // Reuse the historical handoff event. A click is not a WhatsApp send.
    const { platform, ...sessionFilters } = p.filters;
    let quoteStartsQuery = supabaseAdmin.from(T.events)
      .select(`id,${T.sessions}!inner(id)`, { count: "exact", head: true })
      .eq("type", "contact_click").contains("props", { channel: "whatsapp", context: "custom_request" })
      .eq(`${T.sessions}.bot_suspect`, false)
      .gte("at", p.from).lt("at", p.to);
    if (platform) quoteStartsQuery = quoteStartsQuery.eq("platform", platform);
    const { count: quoteStarts, error: quoteStartsError } = await applySessionFilters(quoteStartsQuery, sessionFilters, `${T.sessions}.`);
    check(quoteStartsError);

    // Suspected bot traffic recorded by the server (user agents), for context.
    const { count: suspectHits, error } = await supabaseAdmin
      .from(T.bots)
      .select("id", { count: "exact", head: true })
      .eq("bot_kind", "suspect")
      .gte("at", p.from)
      .lt("at", p.to);
    check(error);

    return {
      truncated,
      totals: {
        visitors: visitorIds.size,
        sessions: sessions.length,
        newVisitors: newCount,
        returningVisitors: visitorIds.size - newCount,
        orders: counted.length,
        quoteStarts: quoteStarts ?? 0,
        orderedSessions,
        conversion: rate(orderedSessions, sessions.length),
        revenueUSD: Math.round(revenue * 100) / 100,
        botSessions,
        suspectHits: suspectHits ?? 0,
      },
      daily: days.map((day) => {
        const d = daily.get(day)!;
        return { day, visitors: d.visitors.size, sessions: d.sessions, orders: d.orders };
      }),
      platforms: [...platforms.entries()].map(([platform, r]) => ({
        platform,
        sessions: r.sessions,
        visitors: r.visitors.size,
        orders: r.orders,
      })),
    };
  });
}
