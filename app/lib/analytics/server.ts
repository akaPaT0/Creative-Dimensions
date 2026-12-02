import "server-only";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { analyticsWritesEnabled, geoFromHeaders } from "./server-config";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cookieValue(header: string, name: string) {
  for (const part of header.split(/;\s*/)) {
    if (part.startsWith(`${name}=`)) {
      try {
        return decodeURIComponent(part.slice(name.length + 1));
      } catch {
        return "";
      }
    }
  }
  return "";
}

/**
 * Visitor and session ids for a request: the Android app sends X-CD-Visitor /
 * X-CD-Session headers, the website sends the cd_vid / cd_sid cookies.
 */
export function analyticsIdsFromRequest(req: Request) {
  const headerVid = req.headers.get("x-cd-visitor")?.trim() ?? "";
  const headerSid = req.headers.get("x-cd-session")?.trim() ?? "";
  if (UUID.test(headerVid) && UUID.test(headerSid)) {
    return { vid: headerVid.toLowerCase(), sid: headerSid.toLowerCase(), platform: "app" as const };
  }
  const cookies = req.headers.get("cookie") ?? "";
  const vid = cookieValue(cookies, "cd_vid");
  const sid = cookieValue(cookies, "cd_sid");
  if (UUID.test(vid) && UUID.test(sid)) return { vid: vid.toLowerCase(), sid: sid.toLowerCase(), platform: "web" as const };
  return null;
}

/**
 * Write the server-side order_placed event. Call inside after(): it never
 * throws, so an analytics problem cannot affect the order.
 */
export async function recordOrderPlaced(params: {
  headers: Headers;
  ids: ReturnType<typeof analyticsIdsFromRequest>;
  userId: string;
  orderId: string;
  orderNumber: string;
  totalUSD: number;
  items: Array<{ slug: string | null; productId: string; qty: number }>;
}) {
  if (!analyticsWritesEnabled()) return;
  try {
    // Orders without tracker ids (cookies blocked, old app) still count, in a session of their own.
    const ids = params.ids ?? { vid: crypto.randomUUID(), sid: crypto.randomUUID(), platform: "web" as const };
    const { country, city } = geoFromHeaders(params.headers);
    const { error } = await supabaseAdmin.rpc("cd_analytics_record_order", {
      p: {
        vid: ids.vid,
        sid: ids.sid,
        platform: ids.platform,
        user_id: params.userId || null,
        country,
        city,
        order_id: params.orderId,
        path: "/checkout",
        props: {
          order_id: params.orderId,
          order_number: params.orderNumber,
          total_usd: Math.round(params.totalUSD * 100) / 100,
          items: params.items.slice(0, 40).map((x) => ({ slug: x.slug, product_id: x.productId, qty: x.qty })),
        },
      },
    }).abortSignal(AbortSignal.timeout(5000));
    if (error) console.error("Analytics order record failed", error.code);
  } catch {
    console.error("Analytics order record failed");
  }
}
