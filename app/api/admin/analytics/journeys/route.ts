import {
  analyticsRoute,
  applySessionFilters,
  check,
  intParam,
  SESSION_LIST_COLS,
  T,
  type SessionRow,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

const PAGE_SIZE = 25;
const SHARE_CODE = /^[a-z0-9]{1,16}$/;

// Journeys: recent sessions, newest first, 25 per page.
// only=ordered | share | ai | bots (default: all human sessions); share=<code> limits to one shared link.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const page = intParam(p.url, "page", 1, 1, 400);
    const only = p.url.searchParams.get("only") || "";
    const share = p.url.searchParams.get("share") || "";

    let q = applySessionFilters(
      supabaseAdmin
        .from(T.sessions)
        .select(SESSION_LIST_COLS, { count: "exact" })
        .gte("started_at", p.from)
        .lt("started_at", p.to),
      p.filters
    );
    q = q.eq("bot_suspect", only === "bots");
    if (only === "ordered") q = q.eq("ordered", true);
    if (only === "share") q = q.not("share_code", "is", null);
    if (only === "ai") q = q.or("source.eq.ai,ai_source.not.is.null");
    if (share && SHARE_CODE.test(share)) q = q.eq("share_code", share);

    const start = (page - 1) * PAGE_SIZE;
    const { data, count, error } = await q
      .order("started_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    check(error);

    return { page, pageSize: PAGE_SIZE, total: count ?? 0, sessions: (data ?? []) as SessionRow[] };
  });
}
