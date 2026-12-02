import { analyticsRoute, rate, sessionsInRange, type SessionRow } from "@/app/lib/analytics/admin-query";

type Group = { sessions: number; visitors: Set<string>; orders: number; ordered: number };

function tally(rows: SessionRow[], key: (s: SessionRow) => string | null) {
  const groups = new Map<string, Group>();
  for (const s of rows) {
    const k = key(s);
    if (!k) continue;
    const g = groups.get(k) ?? { sessions: 0, visitors: new Set<string>(), orders: 0, ordered: 0 };
    g.sessions++;
    g.visitors.add(s.visitor_id);
    const n = s.order_ids?.length ?? 0;
    g.orders += n;
    if (s.ordered || n > 0) g.ordered++;
    groups.set(k, g);
  }
  return [...groups.entries()]
    .map(([name, g]) => ({
      name,
      sessions: g.sessions,
      visitors: g.visitors.size,
      orders: g.orders,
      conversion: rate(g.ordered, g.sessions),
    }))
    .sort((a, b) => b.sessions - a.sessions);
}

// Sources: source / medium, in-app browsers, AI chat referrals and UTM campaigns.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const { rows, truncated } = await sessionsInRange(
      p,
      "visitor_id, source, medium, ai_source, in_app, utm_source, utm_medium, utm_campaign, ordered, order_ids, bot_suspect"
    );
    const sessions = rows.filter((s) => !s.bot_suspect);
    return {
      truncated,
      total: sessions.length,
      sources: tally(sessions, (s) => `${s.source || "other"} / ${s.medium || "none"}`),
      inApp: tally(sessions, (s) => s.in_app),
      ai: tally(sessions, (s) => s.ai_source),
      campaigns: tally(sessions, (s) =>
        s.utm_campaign ? `${s.utm_campaign} · ${s.utm_source || "?"} / ${s.utm_medium || "?"}` : null
      ),
    };
  });
}
