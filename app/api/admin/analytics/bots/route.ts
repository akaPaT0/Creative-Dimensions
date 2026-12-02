import {
  analyticsRoute,
  check,
  countBy,
  dayFormatter,
  daysInRange,
  fetchAll,
  T,
  topEntries,
  applySessionFilters,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

type Hit = { at: string; bot_name: string; bot_kind: string; operator: string | null; path: string };

const BOT_KINDS = ["ai_training", "ai_live", "ai_search", "link_preview", "search", "seo", "other_bot", "suspect"];

// AI & bots: crawler hits by kind and bot, pages taken by AI training crawlers,
// live AI lookups, link previews (shared links) and suspected bots.
// Only the country filter applies to crawler hits.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const hitsQuery = (cols: string) => {
      let q = supabaseAdmin.from(T.bots).select(cols).gte("at", p.from).lt("at", p.to);
      if (p.filters.country) q = q.eq("country", p.filters.country);
      return q;
    };

    const { rows: hits, truncated } = await fetchAll<Hit>(
      () => hitsQuery("at, bot_name, bot_kind, operator, path").order("at", { ascending: true }).order("id"),
      30000
    );

    const kinds = countBy(hits, (h) => h.bot_kind);

    const dayOf = dayFormatter(p.tz);
    const days = daysInRange(p);
    const daily = new Map(days.map((d) => [d, {} as Record<string, number>]));
    const bots = new Map<string, { name: string; operator: string; kind: string; hits: number; last: string }>();
    for (const h of hits) {
      const d = daily.get(dayOf(h.at));
      if (d) d[h.bot_kind] = (d[h.bot_kind] ?? 0) + 1;
      const key = `${h.bot_name}|${h.bot_kind}`;
      const b = bots.get(key) ?? { name: h.bot_name, operator: h.operator || "", kind: h.bot_kind, hits: 0, last: h.at };
      b.hits++;
      if (h.at > b.last) b.last = h.at;
      bots.set(key, b);
    }

    const training = hits.filter((h) => h.bot_kind === "ai_training");
    const trainingPages = topEntries(countBy(training, (h) => h.path), 25).map(([path, count]) => ({ path, hits: count }));

    // Link previews per page, with the apps that fetched them.
    const previews = new Map<string, { hits: number; apps: Map<string, number>; last: string }>();
    for (const h of hits) {
      if (h.bot_kind !== "link_preview") continue;
      const row = previews.get(h.path) ?? { hits: 0, apps: new Map<string, number>(), last: h.at };
      row.hits++;
      row.apps.set(h.bot_name, (row.apps.get(h.bot_name) ?? 0) + 1);
      if (h.at > row.last) row.last = h.at;
      previews.set(h.path, row);
    }

    // Latest live AI lookups (someone asked an AI assistant about this page).
    const { data: live, error: liveError } = await hitsQuery("at, bot_name, operator, path, country")
      .eq("bot_kind", "ai_live")
      .order("at", { ascending: false })
      .limit(100);
    check(liveError);

    // Browser sessions flagged as automated (headless, webdriver, ...).
    const { count: suspectSessions, error: suspectError } = await applySessionFilters(
      supabaseAdmin
        .from(T.sessions)
        .select("id", { count: "exact", head: true })
        .eq("bot_suspect", true)
        .gte("started_at", p.from)
        .lt("started_at", p.to),
      p.filters
    );
    check(suspectError);

    return {
      truncated,
      total: hits.length,
      kinds: BOT_KINDS.map((kind) => ({ kind, hits: kinds.get(kind) ?? 0 })).concat(
        [...kinds.entries()].filter(([k]) => !BOT_KINDS.includes(k)).map(([kind, n]) => ({ kind, hits: n }))
      ),
      daily: days.map((day) => ({ day, ...daily.get(day)! })),
      bots: [...bots.values()].sort((a, b) => b.hits - a.hits).slice(0, 100),
      trainingPages,
      live: live ?? [],
      previews: [...previews.entries()]
        .map(([path, r]) => ({
          path,
          hits: r.hits,
          last: r.last,
          apps: [...r.apps.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, hits: n })),
        }))
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 50),
      suspect: { sessions: suspectSessions ?? 0, hits: kinds.get("suspect") ?? 0 },
    };
  });
}
