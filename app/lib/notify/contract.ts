export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type NotificationKind = "order" | "back_in_stock" | "price_drop" | "review_reply" | "promo" | "event";
export type Platform = "web" | "android";
export type WebKeys = { p256dh: string; auth: string };
export type Audience = { platform: "all" | "app" | "web"; liked_product_id: string | null };
export type Notice = {
  kind: NotificationKind;
  title: string;
  body: string;
  url: string | null;
  image_url: string | null;
  data?: Record<string, string | number>;
};
export type Announcement = Omit<Notice, "kind" | "data"> & { kind: "promo" | "event"; audience: Audience };
export type InboxItem = Notice & {
  id: string;
  created_at: string;
  read_at: string | null;
};
export type Broadcast = Announcement & {
  id: string;
  created_at: string;
  created_by: string | null;
  status: "sending" | "sent" | "failed";
  device_count: number;
  sent_count: number;
  failed_count: number;
};

export type PushPayload = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  image: string | null;
  tag: string;
};

export function buildPushPayload(id: string, notice: Notice): PushPayload {
  return {
    id,
    kind: notice.kind,
    title: notice.title,
    body: notice.body,
    url: notice.url ?? "/shop",
    image: notice.image_url,
    tag: notice.data?.order_id
      ? `order-${notice.data.order_id}`
      : notice.data?.product_id
        ? `${notice.kind}-${notice.data.product_id}`
        : `${notice.kind}-${id}`,
  };
}

export function buildFcmMessage(token: string, payload: PushPayload, siteOrigin: string) {
  const { id, kind, title, body, url, image, tag } = payload;
  const channel_id = kind === "order" ? "orders" : kind === "promo" || kind === "event" ? "promos" : "account";
  return {
    message: {
      token,
      notification: { title, body, ...(image ? { image: new URL(image, siteOrigin).href } : {}) },
      data: { id, kind, url, tag },
      android: { priority: "high", notification: { channel_id, tag, click_action: "OPEN_CD_NOTIFICATION" } },
    },
  };
}

export function shortenNotificationText(value: string, max: number) {
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, " ").trim()).slice(0, max).join("");
}

const SITE_ORIGIN = "https://www.creativedimensionslb.com";
const UNSAFE_URL = /[\\\u0000-\u0020\u007f]/;
const PRODUCT_ID = /^[a-z0-9][a-z0-9_.-]{0,127}$/i;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function text(value: unknown, max: number, multiline = false) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\r\n/g, "\n");
  const controls = multiline ? /[\u0000-\u0009\u000b-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
  return trimmed && !controls.test(trimmed) && Array.from(trimmed).length <= max ? trimmed : null;
}

export function sitePath(value: unknown) {
  if (typeof value !== "string" || value.length > 512 || UNSAFE_URL.test(value)
    || !value.startsWith("/") || value.startsWith("//")) return null;
  const url = new URL(value, SITE_ORIGIN);
  // Dot-segment normalization must not produce a protocol-relative path.
  const path = url.pathname + url.search + url.hash;
  return url.origin === SITE_ORIGIN && !path.startsWith("//") && path.length <= 512 ? path : null;
}

export function httpsUrl(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max || UNSAFE_URL.test(value) || !/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.href.length <= max ? url : null;
  } catch {
    return null;
  }
}

export function parseAnnouncement(input: unknown): Announcement | null {
  const row = record(input);
  if (!row || (row.kind !== "event" && row.kind !== "promo")) return null;
  const title = text(row.title, 80);
  const body = text(row.body, 240, true);
  const url = sitePath(row.url);
  const image = httpsUrl(row.image_url, 1024)?.href ?? sitePath(row.image_url);
  const audience = record(row.audience);
  const platform = audience?.platform;
  const product = audience?.liked_product_id ?? null;
  if (!title || !body || (row.url != null && row.url !== "" && !url)
    || (row.image_url != null && row.image_url !== "" && !image)
    || (platform !== "all" && platform !== "app" && platform !== "web")
    || (product !== null && (typeof product !== "string" || !PRODUCT_ID.test(product)))) return null;
  return { kind: row.kind, title, body, url, image_url: image, audience: { platform, liked_product_id: product } };
}

const FCM_TOKEN = /^[a-z0-9_:\-.]{16,4096}$/i;
const PUBLIC_KEY = /^[a-z0-9_-]{87}$/i;
const AUTH_KEY = /^[a-z0-9_-]{22}$/i;

export function webEndpoint(value: unknown) {
  const url = httpsUrl(value, 2048);
  if (!url || url.hash || url.port || !url.hostname.includes(".") || url.hostname.endsWith(".")
    || /^\d+(\.\d+){3}$/.test(url.hostname)) return null;
  return url;
}

export function deviceToken(value: unknown) {
  if (typeof value !== "string") return null;
  return webEndpoint(value) || FCM_TOKEN.test(value) ? value : null;
}

export function parseDevice(input: unknown) {
  const row = record(input);
  if (!row || (row.platform !== "web" && row.platform !== "android")) return null;
  const token = deviceToken(row.token);
  const promos = row.promos;
  const version = text(row.app_version, 64);
  if (!token || (promos !== undefined && typeof promos !== "boolean") || (row.app_version != null && !version)) return null;
  let keys: WebKeys | null = null;
  if (row.platform === "web") {
    const rawKeys = record(row.keys);
    if (!webEndpoint(token) || typeof rawKeys?.p256dh !== "string" || typeof rawKeys?.auth !== "string"
      || !PUBLIC_KEY.test(rawKeys.p256dh) || !AUTH_KEY.test(rawKeys.auth)) return null;
    keys = { p256dh: rawKeys.p256dh, auth: rawKeys.auth };
  } else if (!FCM_TOKEN.test(token) || row.keys != null) return null;

  return { platform: row.platform, token, keys, promos: promos ?? null, app_version: version };
}

export function parseDeviceMutation(input: unknown, patch: boolean) {
  const row = record(input);
  const token = deviceToken(row?.token);
  if (!token || (patch && typeof row?.promos !== "boolean")) return null;
  return { token, promos: row?.promos === true };
}

export function parseReadRequest(input: unknown): { all: true } | { ids: string[] } | null {
  const row = record(input);
  if (row?.all === true && row.ids === undefined) return { all: true };
  const ids: unknown[] | null = Array.isArray(row?.ids) ? row.ids : null;
  if (!ids || row?.all !== undefined || !ids.length || ids.length > 100
    || !ids.every((id): id is string => typeof id === "string" && UUID.test(id))) return null;
  return { ids: [...new Set(ids)] };
}

export function parseInboxQuery(params: URLSearchParams) {
  const before = params.get("before");
  const limit = params.get("limit") ?? "30";
  if (!/^(?:[1-9]\d?|100)$/.test(limit) || (before !== null && (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(before)
    || !Number.isFinite(Date.parse(before))))) return null;
  return { before, limit: Number(limit) };
}
