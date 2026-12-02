/**
 * First-party browser analytics. `track(type, props)` queues an event; events
 * are sent in small batches to POST /api/a, and with sendBeacon when the page
 * is hidden or closed. Nothing is sent from /admin, from known bots, or during
 * server rendering. See app/components/AnalyticsTracker.tsx for page views.
 */
import { attribute, describeDevice, type Attribution, type DeviceInfo } from "./attribution";
import { classifyBot } from "./bots";

export type EventType =
  | "page_view"
  | "product_view"
  | "product_time"
  | "option_select"
  | "search"
  | "add_to_cart"
  | "remove_from_cart"
  | "cart_view"
  | "checkout_start"
  | "share_created"
  | "share_open"
  | "notification_open"
  | "contact_click"
  | "sign_up"
  | "sign_in"
  | "outbound_click";

type Props = Record<string, unknown>;
type QueuedEvent = {
  type: EventType;
  at: string;
  path: string;
  product_slug?: string;
  category?: string;
  props: Props;
};
type SessionInfo = Attribution & DeviceInfo & { bot_suspect: boolean };

export type CurrentProduct = { id: string; slug: string; category: string; name: string; priceUSD: number | null };

const VISITOR_COOKIE = "cd_vid";
const SESSION_COOKIE = "cd_sid";
const SESSION_STORE = "cd_a_session";
const SESSION_SECONDS = 30 * 60;
const VISITOR_SECONDS = 365 * 24 * 60 * 60;
const ENDPOINT = "/api/a";
const MAX_BATCH = 50;
const FLUSH_DELAY_MS = 4000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const queue: QueuedEvent[] = [];
let timer: number | null = null;
let listening = false;
let session: { sid: string; info: SessionInfo } | null = null;
// Ask the server to link a signed-in account on the first batch of each page load.
let linkAccount = true;
let firstDocumentView = true;
let currentProduct: CurrentProduct | null = null;
let botState: "unknown" | "bot" | "human" | "suspect" = "unknown";

function isBrowser() {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

export function isUntrackedPath(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function classify() {
  if (botState !== "unknown") return botState;
  const ua = navigator.userAgent;
  const bot = classifyBot(ua);
  if (bot && bot.kind !== "suspect") botState = "bot";
  else if (bot || navigator.webdriver) botState = "suspect";
  else botState = "human";
  return botState;
}

function randomId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Short share code, 8 characters [a-z0-9]. */
export function randomShareCode() {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (x) => alphabet[x % alphabet.length]).join("");
}

function readCookie(name: string) {
  const match = document.cookie.split("; ").find((x) => x.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

function storedSession(sid: string): SessionInfo | null {
  try {
    const raw = localStorage.getItem(SESSION_STORE);
    const parsed = raw ? (JSON.parse(raw) as { sid?: string; info?: SessionInfo }) : null;
    return parsed?.sid === sid && parsed.info ? parsed.info : null;
  } catch {
    return null;
  }
}

/** Visitor and session ids, renewing the 30-minute session on every call. */
function ids() {
  let vid = readCookie(VISITOR_COOKIE);
  if (!UUID.test(vid)) vid = randomId();
  writeCookie(VISITOR_COOKIE, vid, VISITOR_SECONDS);

  let sid = readCookie(SESSION_COOKIE);
  if (!UUID.test(sid)) sid = "";
  if (!sid || session?.sid !== sid) {
    const known = sid ? storedSession(sid) : null;
    if (sid && known) {
      session = { sid, info: known };
    } else {
      sid = sid || randomId();
      // Only the first page of this document knows the real referrer; later
      // sessions in the same tab (after 30 idle minutes) count as direct.
      const ua = navigator.userAgent;
      const info: SessionInfo = {
        ...attribute({
          url: location.href,
          referrer: firstDocumentView ? document.referrer : "",
          userAgent: ua,
          ownHost: location.hostname,
        }),
        ...describeDevice(ua, navigator.maxTouchPoints || 0),
        bot_suspect: classify() === "suspect",
      };
      session = { sid, info };
      try {
        localStorage.setItem(SESSION_STORE, JSON.stringify(session));
      } catch {
        // Kept in memory only.
      }
    }
  }
  writeCookie(SESSION_COOKIE, sid, SESSION_SECONDS);
  return { vid, sid, info: session!.info };
}

function trimProps(props: Props): Props {
  const out: Props = {};
  for (const [key, value] of Object.entries(props).slice(0, 12)) {
    if (value === undefined) continue;
    if (typeof value === "string") out[key] = value.slice(0, 200);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) out[key] = value;
    else {
      // Small lists/objects only (e.g. order items); anything larger is dropped.
      const json = JSON.stringify(value);
      if (json && json.length <= 1000) out[key] = JSON.parse(json);
    }
  }
  return out;
}

function listen() {
  if (listening) return;
  listening = true;
  const onHide = () => flush(true);
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") onHide();
  });
}

function schedule() {
  if (timer !== null) return;
  timer = window.setTimeout(() => {
    timer = null;
    flush(false);
  }, FLUSH_DELAY_MS);
}

/** Send queued events now. `beacon` for page hide/unload. */
export function flush(beacon = false) {
  if (!isBrowser() || queue.length === 0) return;
  if (timer !== null) {
    window.clearTimeout(timer);
    timer = null;
  }
  while (queue.length) {
    const events = queue.splice(0, MAX_BATCH);
    const { vid, sid, info } = ids();
    const body = JSON.stringify({ vid, sid, platform: "web", link: linkAccount, session: info, events });
    linkAccount = false;
    let sent = false;
    if (beacon && typeof navigator.sendBeacon === "function") {
      try {
        sent = navigator.sendBeacon(ENDPOINT, body);
      } catch {
        sent = false;
      }
    }
    if (!sent) {
      fetch(ENDPOINT, {
        method: "POST",
        body,
        keepalive: true,
        credentials: "same-origin",
        headers: { "Content-Type": "text/plain" },
      }).catch(() => {});
    }
  }
}

/**
 * Record an analytics event. Safe to call anywhere on the client; does
 * nothing on the server, on /admin and for known bots.
 */
export function track(
  type: EventType,
  props: Props = {},
  options: { product_slug?: string; category?: string; path?: string; now?: boolean } = {}
) {
  if (!isBrowser()) return;
  try {
    if (isUntrackedPath(location.pathname) || classify() === "bot") return;
    listen();
    ids();
    const product = currentProduct;
    const productId = typeof props.product_id === "string" ? props.product_id : "";
    const matches = product && (!productId || productId === product.id);
    queue.push({
      type,
      at: new Date().toISOString(),
      path: options.path ?? location.pathname,
      product_slug: options.product_slug ?? (matches && type !== "page_view" && type !== "search" ? product.slug : undefined),
      category: options.category ?? (matches && type !== "page_view" && type !== "search" ? product.category : undefined),
      props: trimProps(props),
    });
    if (type === "page_view") firstDocumentView = false;
    if (type === "sign_in" || type === "sign_up") linkAccount = true;
    if (options.now || queue.length >= 20) flush(false);
    else schedule();
  } catch {
    // Analytics must never break the shop.
  }
}

/** The product page being viewed, so cart and option events can name it. */
export function setCurrentProduct(product: CurrentProduct | null) {
  currentProduct = product;
}

export function getCurrentProduct() {
  return currentProduct;
}

/** Visitor/session ids for headers on same-origin requests (e.g. checkout). */
export function analyticsIds() {
  if (!isBrowser()) return null;
  try {
    if (classify() === "bot") return null;
    const { vid, sid } = ids();
    return { vid, sid };
  } catch {
    return null;
  }
}
