import { after, NextResponse } from "next/server";
import { readBoundedBody } from "@/app/lib/security/request-body";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { getCookieToken } from "@/app/lib/supabase/auth-server";
import { getProducts } from "@/app/lib/products-db";
import { slugify } from "@/app/lib/product-url";
import { classifyBot } from "@/app/lib/analytics/bots";
import { SHARE_CODE } from "@/app/lib/analytics/attribution";
import { analyticsWritesEnabled, geoFromHeaders } from "@/app/lib/analytics/server-config";

/**
 * First-party analytics collection. Same-origin browser batches (and later the
 * Android app). Everything is validated and capped here; the database work
 * runs after the 204 is sent. order_placed is written only by /api/orders.
 */

const MAX_BYTES = 48 * 1024;
const MAX_EVENTS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Field = "str" | "short" | "num" | "int" | "code" | "slug" | "items" | "uuid";
const EVENT_PROPS: Record<string, Record<string, Field>> = {
  page_view: { title: "str", ms_on_previous: "int" },
  product_view: { slug: "slug", name: "str", price_usd: "num", product_id: "short" },
  product_time: { slug: "slug", seconds: "int", product_id: "short" },
  option_select: { slug: "slug", option: "short", value: "str", product_id: "short" },
  search: { query: "short", results: "int" },
  add_to_cart: { slug: "slug", qty: "int", price_usd: "num", option: "str", product_id: "short" },
  remove_from_cart: { slug: "slug", qty: "int", product_id: "short" },
  cart_view: { items: "int", subtotal_usd: "num" },
  checkout_start: { items: "int", total_usd: "num" },
  share_created: { code: "code", path: "str", channel: "short" },
  share_open: { code: "code" },
  notification_open: { notification_id: "uuid" },
  contact_click: { channel: "short", context: "short" },
  sign_up: { method: "short" },
  sign_in: { method: "short" },
  outbound_click: { url: "str" },
};

const SOURCES = new Set(["instagram", "whatsapp", "facebook", "tiktok", "google", "bing", "ai", "shared_link", "email", "direct", "other"]);
const AI_SOURCES = new Set(["chatgpt", "perplexity", "claude", "gemini", "copilot", "other_ai"]);
const IN_APPS = new Set(["instagram", "facebook", "tiktok", "whatsapp", "snapchat"]);
const DEVICES = new Set(["mobile", "tablet", "desktop"]);
const CONTACT_CHANNELS = new Set(["whatsapp", "instagram", "phone", "email"]);

function text(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const v = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
  return v || null;
}

function num(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function slug(value: unknown) {
  const v = text(value, 160);
  return v ? slugify(v).slice(0, 120) || null : null;
}

function path(value: unknown) {
  const v = text(value, 300);
  return v && v.startsWith("/") ? v.split(/[?#]/)[0] : null;
}

function field(kind: Field, value: unknown) {
  switch (kind) {
    case "str": return text(value, 200);
    case "short": return text(value, 60);
    case "num": return num(value, 0, 1_000_000);
    case "int": { const n = num(value, 0, 864_000_000); return n === null ? null : Math.round(n); }
    case "code": { const v = text(value, 8)?.toLowerCase() ?? ""; return SHARE_CODE.test(v) ? v : null; }
    case "uuid": return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
    case "slug": return slug(value);
    default: return null;
  }
}

function cleanEvent(raw: unknown, now: number) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const type = typeof row.type === "string" ? row.type : "";
  const schema = EVENT_PROPS[type];
  if (!schema) return null; // Unknown types, including order_placed, are dropped.

  const input = row.props && typeof row.props === "object" ? (row.props as Record<string, unknown>) : {};
  const props: Record<string, string | number> = {};
  for (const [key, kind] of Object.entries(schema)) {
    const value = field(kind, input[key]);
    if (value !== null) props[key] = value;
  }
  if (type === "contact_click" && !CONTACT_CHANNELS.has(String(props.channel))) return null;
  if ((type === "share_created" || type === "share_open") && !props.code) return null;
  if (type === "notification_open" && !props.notification_id) return null;
  if (type === "share_created" && typeof props.path === "string") props.path = path(props.path) ?? "/";

  const at = typeof row.at === "string" ? Date.parse(row.at) : NaN;
  // Client clocks drift; anything far off is stamped with the server time.
  const time = Number.isFinite(at) && at > now - 7 * 86_400_000 && at < now + 60_000 ? Math.min(at, now) : now;

  return {
    type,
    at: new Date(time).toISOString(),
    path: path(row.path),
    product_slug: slug(row.product_slug) ?? (typeof props.slug === "string" ? props.slug : null),
    category: text(row.category, 60),
    props,
  };
}

function cleanSession(raw: unknown) {
  const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = (value: unknown, allowed: Set<string>) => (typeof value === "string" && allowed.has(value) ? value : null);
  const share = text(s.share_code, 8)?.toLowerCase() ?? "";
  return {
    source: pick(s.source, SOURCES) ?? "other",
    medium: text(s.medium, 40)?.toLowerCase() ?? null,
    ai_source: pick(s.ai_source, AI_SOURCES),
    referrer: text(s.referrer, 300),
    landing_path: path(s.landing_path),
    utm_source: text(s.utm_source, 100),
    utm_medium: text(s.utm_medium, 100),
    utm_campaign: text(s.utm_campaign, 100),
    share_code: SHARE_CODE.test(share) ? share : null,
    in_app: pick(s.in_app, IN_APPS),
    device: pick(s.device, DEVICES),
    os: text(s.os, 30),
    browser: text(s.browser, 30),
    bot_suspect: s.bot_suspect === true,
  };
}

const noContent = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  // Only our own pages (or the app, which sends no Origin) may post here.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const bytes = await readBoundedBody(req, MAX_BYTES);
  if (!bytes) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const body = await new Response(bytes).json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const vid = typeof body.vid === "string" && UUID.test(body.vid) ? body.vid.toLowerCase() : "";
  const sid = typeof body.sid === "string" && UUID.test(body.sid) ? body.sid.toLowerCase() : "";
  if (!vid || !sid || !Array.isArray(body.events)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  // Known crawlers are counted by proxy.ts, not here.
  const bot = classifyBot(req.headers.get("user-agent"));
  if (bot && bot.kind !== "suspect") return noContent();

  const now = Date.now();
  const events = body.events.slice(0, MAX_EVENTS).map((e) => cleanEvent(e, now)).filter((e) => e !== null);
  if (events.length === 0 || !analyticsWritesEnabled()) return noContent();

  const session = cleanSession(body.session);
  if (bot) session.bot_suspect = true;
  const platform = body.platform === "app" ? "app" : "web";
  const { country, city } = geoFromHeaders(req.headers);
  const ip = getClientIp(req.headers);
  const authHeader = req.headers.get("authorization") ?? "";
  const token = body.link === true
    ? authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : await getCookieToken()
    : "";

  after(async () => {
    try {
      // Many phones share one carrier address in Lebanon, so the per-address limit is generous.
      const limited = await enforceRateLimits(["analytics:visitor", vid, 240, 600], ["analytics:ip", ip, 2400, 600]);
      if (limited) return;

      let userId: string | null = null;
      if (token) {
        const { data } = await supabaseAdmin.auth.getUser(token);
        userId = data.user?.id ?? null;
      }

      // Cart buttons outside product pages only know the product id.
      if (events.some((e) => !e.product_slug && typeof e.props.product_id === "string")) {
        const byId = new Map((await getProducts()).map((p) => [String(p.id), p]));
        for (const e of events) {
          const product = !e.product_slug && typeof e.props.product_id === "string" ? byId.get(e.props.product_id) : undefined;
          if (product) {
            e.product_slug = slugify(String(product.slug));
            e.category = e.category ?? product.category ?? null;
          }
        }
      }

      const { error } = await supabaseAdmin
        .rpc("cd_analytics_collect", { p: { vid, sid, platform, user_id: userId, country, city, session, events } })
        .abortSignal(AbortSignal.timeout(5000));
      if (error) console.error("Analytics collect failed", error.code);

      // Keep 12 months: purge now and then rather than on a schedule.
      if (Math.random() < 0.002) await supabaseAdmin.rpc("cd_analytics_purge");
    } catch {
      console.error("Analytics collect failed");
    }
  });

  return noContent();
}
