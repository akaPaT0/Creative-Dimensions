import "server-only";
import { NextResponse } from "next/server";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

// Shared helpers for the admin analytics API (/api/admin/analytics/*).
// Tables follow the shared analytics contract (cd_analytics_*). Every read is
// bounded by a date range and a row cap; the shop is small, so totals are
// aggregated here instead of in database functions.

export const T = {
  visitors: "cd_analytics_visitors",
  sessions: "cd_analytics_sessions",
  events: "cd_analytics_events",
  bots: "cd_analytics_bot_hits",
  shares: "cd_analytics_shares",
} as const;

export type Filters = { source?: string; device?: string; country?: string; platform?: string };
export type Params = { from: string; to: string; tz: string; filters: Filters; url: URL };

const MAX_SPAN_MS = 366 * 24 * 3600 * 1000;
const FILTER_VALUE = /^[A-Za-z0-9_.-]{1,40}$/;
const PAGE = 1000; // PostgREST returns at most 1000 rows per request.

/** The analytics tables (or their relationships) do not exist yet. */
export class NotReady extends Error {}

type DbError = { code?: string; message?: string } | null;

export function check(error: DbError) {
  if (!error) return;
  const code = error.code || "";
  // 42P01 undefined table, PGRST205 table not in schema cache, PGRST200 missing relationship,
  // 42703 undefined column, 42883 undefined function.
  if (["42P01", "PGRST205", "PGRST200", "42703", "42883", "PGRST202"].includes(code)) throw new NotReady(code);
  throw new Error(`${code} ${error.message || "query failed"}`.trim());
}

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function parseParams(url: URL): Params | { error: string } {
  const sp = url.searchParams;
  const now = Date.now();
  const toMs = sp.get("to") ? Date.parse(sp.get("to") as string) : now;
  const fromMs = sp.get("from") ? Date.parse(sp.get("from") as string) : toMs - 7 * 24 * 3600 * 1000;
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs >= toMs) return { error: "Invalid date range." };
  if (toMs - fromMs > MAX_SPAN_MS) return { error: "Pick a range of one year or less." };
  const tzRaw = sp.get("tz") || "Asia/Beirut";
  const tz = tzRaw.length <= 64 && validTimeZone(tzRaw) ? tzRaw : "Asia/Beirut";

  const filters: Filters = {};
  for (const key of ["source", "device", "country", "platform"] as const) {
    const value = sp.get(key)?.trim();
    if (!value) continue;
    if (!FILTER_VALUE.test(value)) return { error: `Invalid ${key}.` };
    filters[key] = value;
  }
  return { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(), tz, filters, url };
}

const noStore = { "Cache-Control": "private, no-store" };

/** Admin check, parameter parsing and the "tables not created yet" state for every route. */
export async function analyticsRoute(req: Request, run: (p: Params) => Promise<Record<string, unknown>>) {
  const admin = await requireSupabaseAdmin(req);
  if ("response" in admin) return admin.response;

  const parsed = parseParams(new URL(req.url));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  try {
    const data = await run(parsed);
    return NextResponse.json({ ok: true, ready: true, ...data }, { headers: noStore });
  } catch (error) {
    if (error instanceof NotReady) {
      return NextResponse.json({ ok: true, ready: false }, { headers: noStore });
    }
    console.error("Admin analytics query failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not load analytics." }, { status: 503, headers: noStore });
  }
}

// The Supabase builders are deeply generic; keep the shape we use loose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

/** Session filters (source, device, country, platform) applied to a sessions query. */
export function applySessionFilters(q: Query, f: Filters, prefix = ""): Query {
  let out = q;
  if (f.source) out = out.eq(`${prefix}source`, f.source);
  if (f.device) out = out.eq(`${prefix}device`, f.device);
  if (f.country) out = out.eq(`${prefix}country`, f.country);
  if (f.platform) out = out.eq(`${prefix}platform`, f.platform);
  return out;
}

/** Reads a query page by page (1000 rows each) up to `cap` rows. */
export async function fetchAll<R>(build: () => Query, cap: number): Promise<{ rows: R[]; truncated: boolean }> {
  const rows: R[] = [];
  for (let start = 0; start < cap; start += PAGE) {
    const end = Math.min(start + PAGE, cap) - 1;
    const { data, error } = await build().range(start, end);
    check(error);
    const page = (data ?? []) as R[];
    rows.push(...page);
    if (page.length < end - start + 1) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

export type SessionRow = {
  id: string;
  visitor_id: string;
  started_at: string;
  last_at: string;
  source: string;
  medium: string | null;
  ai_source: string | null;
  referrer: string | null;
  landing_path: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  share_code: string | null;
  in_app: string | null;
  platform: string;
  country: string | null;
  city: string | null;
  device: string | null;
  os: string | null;
  browser: string | null;
  user_id: string | null;
  page_count: number;
  event_count: number;
  bot_suspect: boolean;
  ordered: boolean;
  order_ids: string[] | null;
};

export const SESSION_LIST_COLS =
  "id, visitor_id, started_at, last_at, source, medium, ai_source, referrer, landing_path, utm_source, utm_medium, utm_campaign, share_code, in_app, platform, country, city, device, os, browser, user_id, page_count, event_count, bot_suspect, ordered, order_ids";

/** Sessions that started in the range, with the session filters applied. */
export function sessionsInRange(p: Params, cols: string, cap = 20000) {
  return fetchAll<SessionRow>(
    () =>
      applySessionFilters(
        supabaseAdmin.from(T.sessions).select(cols).gte("started_at", p.from).lt("started_at", p.to),
        p.filters
      ).order("started_at", { ascending: true }).order("id", { ascending: true }),
    cap
  );
}

export type OrderRow = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  total_usd: number | string;
  items: unknown;
};

/** Orders by id, in chunks so the URL stays short. */
export async function ordersByIds(ids: string[]): Promise<Map<string, OrderRow>> {
  const unique = [...new Set(ids.filter(Boolean))].slice(0, 2000);
  const out = new Map<string, OrderRow>();
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select("id, order_number, status, created_at, total_usd, items")
      .in("id", unique.slice(i, i + 100));
    if (error) throw new Error(`orders: ${error.message}`);
    for (const row of (data ?? []) as OrderRow[]) out.set(String(row.id), row);
  }
  return out;
}

export function num(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function isCountedOrder(o: OrderRow | undefined) {
  return Boolean(o && o.status !== "cancelled" && o.status !== "refunded");
}

export function orderItems(o: OrderRow) {
  const items = Array.isArray(o.items) ? (o.items as Record<string, unknown>[]) : [];
  return items.map((it) => ({
    productId: typeof it.productId === "string" ? it.productId : "",
    name: typeof it.name === "string" ? it.name : "",
    quantity: num(it.quantity),
  }));
}

/** Local calendar day (YYYY-MM-DD) of a timestamp in the admin's time zone. */
export function dayFormatter(tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  return (iso: string | number | Date) => f.format(new Date(iso));
}

/** Every local day touched by the range, oldest first. */
export function daysInRange(p: Params) {
  const key = dayFormatter(p.tz);
  const days: string[] = [];
  const start = Date.parse(p.from);
  const end = Date.parse(p.to) - 1;
  for (let t = start; t <= end; t += 6 * 3600 * 1000) {
    const d = key(t);
    if (days[days.length - 1] !== d) days.push(d);
  }
  const last = key(end);
  if (days[days.length - 1] !== last) days.push(last);
  return days;
}

export function countBy<T>(rows: T[], key: (row: T) => string | null | undefined) {
  const out = new Map<string, number>();
  for (const row of rows) {
    const k = key(row);
    if (!k) continue;
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export function topEntries(map: Map<string, number>, limit: number) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

export function rate(part: number, whole: number) {
  return whole > 0 ? part / whole : 0;
}

export function readProps(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function intParam(url: URL, name: string, fallback: number, min: number, max: number) {
  const n = Number.parseInt(url.searchParams.get(name) || "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
