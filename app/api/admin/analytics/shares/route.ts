import {
  analyticsRoute,
  check,
  fetchAll,
  isCountedOrder,
  num,
  orderItems,
  ordersByIds,
  readProps,
  sessionsInRange,
  T,
} from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

type Share = {
  code: string;
  created_at: string;
  path: string;
  product_slug: string | null;
  channel: string | null;
  opens: number;
};

const SHARE_COLS = "code, created_at, path, product_slug, channel, opens";

// Shared links: every share code created or used in the range, its visits and what those visitors ordered.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const { data: created, error } = await supabaseAdmin
      .from(T.shares)
      .select(SHARE_COLS)
      .gte("created_at", p.from)
      .lt("created_at", p.to)
      .order("created_at", { ascending: false })
      .limit(300);
    check(error);

    const { rows } = await sessionsInRange(p, "id, visitor_id, share_code, ordered, order_ids, bot_suspect", 10000);
    const sessions = rows.filter((s) => s.share_code && !s.bot_suspect);

    const shares = new Map<string, Share>(((created ?? []) as Share[]).map((s) => [s.code, s]));
    const missing = [...new Set(sessions.map((s) => s.share_code as string))].filter((c) => !shares.has(c)).slice(0, 500);
    for (let i = 0; i < missing.length; i += 100) {
      const { data, error: e } = await supabaseAdmin.from(T.shares).select(SHARE_COLS).in("code", missing.slice(i, i + 100));
      check(e);
      for (const s of (data ?? []) as Share[]) shares.set(s.code, s);
    }

    // Which products each order contained, from the order_placed events (slugs) and the orders table (names).
    const orderedSessions = sessions.filter((s) => s.ordered || (s.order_ids?.length ?? 0) > 0);
    const orderSlugs = new Map<string, Map<string, number>>();
    const orderedIds = orderedSessions.map((s) => s.id);
    for (let i = 0; i < orderedIds.length; i += 100) {
      const { rows: events } = await fetchAll<{ props: unknown }>(
        () =>
          supabaseAdmin
            .from(T.events)
            .select("props")
            .eq("type", "order_placed")
            .in("session_id", orderedIds.slice(i, i + 100))
            .order("id"),
        2000
      );
      for (const e of events) {
        const props = readProps(e.props);
        const orderId = typeof props.order_id === "string" ? props.order_id : String(props.order_id ?? "");
        if (!orderId) continue;
        const slugs = new Map<string, number>();
        for (const item of Array.isArray(props.items) ? props.items : []) {
          const it = readProps(item);
          if (typeof it.slug === "string") slugs.set(it.slug, (slugs.get(it.slug) ?? 0) + Math.max(1, num(it.qty)));
        }
        orderSlugs.set(orderId, slugs);
      }
    }
    const orders = await ordersByIds(orderedSessions.flatMap((s) => s.order_ids ?? []));

    const byCode = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const list = byCode.get(s.share_code as string) ?? [];
      list.push(s);
      byCode.set(s.share_code as string, list);
    }

    const result = [...shares.values()].map((share) => {
      const list = byCode.get(share.code) ?? [];
      const target = (share.product_slug || "").toLowerCase();
      let sameQty = 0;
      let otherQty = 0;
      const orderList = [...new Set(list.flatMap((s) => s.order_ids ?? []))].flatMap((id) => {
        const o = orders.get(id);
        if (!o || !isCountedOrder(o)) return [];
        // The order_placed event lists product slugs; the order row lists product ids and names.
        const slugs = [...(orderSlugs.get(id) ?? new Map<string, number>()).entries()];
        const targetQty = slugs.filter(([s]) => s.toLowerCase() === target).reduce((a, [, n]) => a + n, 0);
        const allSame = slugs.length > 0 && targetQty > 0 && slugs.every(([s]) => s.toLowerCase() === target);
        const noneSame = slugs.length > 0 && targetQty === 0;
        const items = orderItems(o).map((it) => {
          const byId = Boolean(target) && it.productId.toLowerCase() === target;
          const same: boolean | null = !target ? false : allSame ? true : noneSame ? byId : slugs.length ? (byId ? true : null) : byId;
          return { name: it.name || it.productId, quantity: it.quantity, same };
        });
        const totalQty = items.reduce((a, it) => a + it.quantity, 0);
        const sameHere = slugs.length ? targetQty : items.filter((it) => it.same).reduce((a, it) => a + it.quantity, 0);
        sameQty += sameHere;
        otherQty += Math.max(0, totalQty - sameHere);
        return [{ id, orderNumber: o.order_number, totalUSD: num(o.total_usd), createdAt: o.created_at, items }];
      });
      return {
        code: share.code,
        path: share.path,
        productSlug: share.product_slug,
        channel: share.channel,
        createdAt: share.created_at,
        opens: share.opens,
        sessions: list.length,
        visitors: new Set(list.map((s) => s.visitor_id)).size,
        orders: orderList,
        sameQty,
        otherQty,
      };
    });
    result.sort((a, b) => b.sessions - a.sessions || b.createdAt.localeCompare(a.createdAt));
    return { shares: result.slice(0, 300) };
  });
}
