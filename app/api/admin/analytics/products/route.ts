import {
  analyticsRoute,
  applySessionFilters,
  fetchAll,
  num,
  rate,
  readProps,
  T,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

type EventRow = { session_id: string; type: string; product_slug: string | null; props: unknown };

const TYPES = ["product_view", "product_time", "add_to_cart", "checkout_start", "order_placed", "search"];
const FUNNEL = ["product_view", "add_to_cart", "checkout_start", "order_placed"] as const;

// Products: views, time on page, add-to-cart and ordered quantity per product,
// the shopping funnel (sessions reaching each step) and site searches.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    // Join each event to its session to drop suspected bots and apply the session filters.
    const { platform, ...sessionFilters } = p.filters;
    const { rows: events, truncated } = await fetchAll<EventRow>(() => {
      let q = supabaseAdmin
        .from(T.events)
        .select(`session_id, type, product_slug, props, ${T.sessions}!inner(bot_suspect)`)
        .in("type", TYPES)
        .gte("at", p.from)
        .lt("at", p.to)
        .eq(`${T.sessions}.bot_suspect`, false);
      if (platform) q = q.eq("platform", platform);
      return applySessionFilters(q, sessionFilters, `${T.sessions}.`).order("id", { ascending: true });
    }, 50000);

    type P = { slug: string; name: string; views: number; viewers: Set<string>; timeSum: number; timeN: number; carts: number; cartQty: number; orderedQty: number };
    const products = new Map<string, P>();
    const get = (slug: string) => {
      let row = products.get(slug);
      if (!row) {
        row = { slug, name: "", views: 0, viewers: new Set(), timeSum: 0, timeN: 0, carts: 0, cartQty: 0, orderedQty: 0 };
        products.set(slug, row);
      }
      return row;
    };

    const funnel = new Map<string, Set<string>>(FUNNEL.map((t) => [t, new Set<string>()]));
    const searches = new Map<string, { count: number; zero: number; results: number }>();

    for (const e of events) {
      funnel.get(e.type)?.add(e.session_id);
      const props = readProps(e.props);
      const slug = e.product_slug || (typeof props.slug === "string" ? props.slug : "");
      switch (e.type) {
        case "product_view": {
          if (!slug) break;
          const row = get(slug);
          row.views++;
          row.viewers.add(e.session_id);
          if (typeof props.name === "string" && props.name) row.name = props.name;
          break;
        }
        case "product_time": {
          const seconds = num(props.seconds);
          if (!slug || seconds <= 0 || seconds > 3600) break;
          const row = get(slug);
          row.timeSum += seconds;
          row.timeN++;
          break;
        }
        case "add_to_cart": {
          if (!slug) break;
          const row = get(slug);
          row.carts++;
          row.cartQty += Math.max(1, num(props.qty));
          break;
        }
        case "order_placed": {
          for (const item of Array.isArray(props.items) ? props.items : []) {
            const it = readProps(item);
            if (typeof it.slug === "string" && it.slug) get(it.slug).orderedQty += Math.max(1, num(it.qty));
          }
          break;
        }
        case "search": {
          const query = typeof props.query === "string" ? props.query.trim().toLowerCase().slice(0, 80) : "";
          if (!query) break;
          const row = searches.get(query) ?? { count: 0, zero: 0, results: 0 };
          row.count++;
          const results = num(props.results);
          row.results += results;
          if (results === 0) row.zero++;
          searches.set(query, row);
          break;
        }
      }
    }

    const funnelRows = FUNNEL.map((step) => ({ step, sessions: funnel.get(step)!.size }));
    const searchRows = [...searches.entries()].map(([query, s]) => ({
      query,
      count: s.count,
      zero: s.zero,
      avgResults: s.count ? s.results / s.count : 0,
    }));

    return {
      truncated,
      products: [...products.values()]
        .map((r) => ({
          slug: r.slug,
          name: r.name,
          views: r.views,
          viewers: r.viewers.size,
          avgSeconds: r.timeN ? r.timeSum / r.timeN : null,
          addToCart: r.carts,
          cartQty: r.cartQty,
          orderedQty: r.orderedQty,
          cartRate: rate(r.carts, r.views),
        }))
        .sort((a, b) => b.views - a.views || b.orderedQty - a.orderedQty)
        .slice(0, 200),
      funnel: funnelRows,
      searches: {
        total: searchRows.reduce((a, s) => a + s.count, 0),
        top: [...searchRows].sort((a, b) => b.count - a.count).slice(0, 30),
        zero: searchRows.filter((s) => s.zero > 0).sort((a, b) => b.zero - a.zero).slice(0, 30),
      },
    };
  });
}
