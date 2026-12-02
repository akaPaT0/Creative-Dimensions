import type { WebKeys } from "./contract";

const KEY = "cd_web_push";
const CHANGE = "cd-web-push-change";
const VAPID_KEY = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;
const API = "/api/notifications/devices";
export const DEFAULT_PUSH = { enabled: false, promos: false, userId: null } as const;
type Preference = { enabled: boolean; promos: boolean; userId: string | null };
type Identity = { id: string; accessToken: string } | null;
let activeUserId: string | null | undefined;

export function pushPreferenceSnapshot() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function readPushPreference(snapshot = pushPreferenceSnapshot()): Preference {
  try {
    return snapshot ? { ...DEFAULT_PUSH, ...JSON.parse(snapshot) } : DEFAULT_PUSH;
  } catch {
    return DEFAULT_PUSH;
  }
}

function save(preference: Preference) {
  localStorage.setItem(KEY, JSON.stringify(preference));
  window.dispatchEvent(new Event(CHANGE));
}

export function subscribePushPreference(listener: () => void) {
  window.addEventListener(CHANGE, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener("storage", listener);
  };
}

export function pushSupport() {
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (!VAPID_KEY) return "unavailable";
  if (iOS && !standalone) return "install";
  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window)
    || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "supported";
}

async function subscription() {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return await registration?.pushManager?.getSubscription() ?? null;
}

async function deviceRequest(method: string, data: object, identity: Identity) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (identity) headers.set("Authorization", `Bearer ${identity.accessToken}`);
  const res = await fetch(API, {
    method, headers, credentials: "omit", body: JSON.stringify(data), signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("Couldn’t save notification settings. Try again.");
}

function register(push: PushSubscription, promos: boolean, identity: Identity) {
  return deviceRequest("POST", {
    platform: "web", token: push.endpoint, keys: push.toJSON().keys as WebKeys, promos,
  }, identity);
}

export async function enableWebPush(identity: Identity, promos: boolean) {
  if (!VAPID_KEY || pushSupport() !== "supported") throw new Error("Push notifications are unavailable.");
  // Keep the permission request inside the button's user gesture for iOS.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  const push = current ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: VAPID_KEY,
  });
  const userId = identity?.id ?? null;
  try {
    await register(push, promos, identity);
    if (activeUserId !== undefined && userId !== activeUserId) {
      await deviceRequest("DELETE", { token: push.endpoint }, null).catch(() => {});
      await push.unsubscribe().catch(() => {});
      throw new Error("Your session changed. Turn on push again for this session.");
    }
  } catch (error) {
    if (!current) await push.unsubscribe().catch(() => {});
    throw error;
  }
  save({ enabled: true, promos, userId });
}

export async function disableWebPush(identity: Identity, preservePromos = true) {
  const pref = readPushPreference();
  if (!pref.enabled) return;
  const push = await subscription();
  if (push) {
    // Unsubscribe locally even if the shop endpoint is down, for instance on a shared browser.
    const [local, remote] = await Promise.allSettled([
      push.unsubscribe(),
      deviceRequest("DELETE", { token: push.endpoint }, identity),
    ]);
    if (local.status === "rejected" && remote.status === "rejected") {
      throw new Error("Couldn’t turn off push notifications. Try again.");
    }
  }
  save({ enabled: false, promos: preservePromos && pref.promos, userId: null });
}

export async function setWebPromos(promos: boolean, identity: Identity) {
  const pref = readPushPreference();
  if (pref.enabled) {
    const push = await subscription();
    if (push) {
      await deviceRequest("PATCH", { token: push.endpoint, promos }, identity);
    } else {
      save({ enabled: false, promos, userId: null });
      return;
    }
  }
  save({ ...pref, promos });
}

export async function syncWebPushIdentity(identity: Identity) {
  activeUserId = identity?.id ?? null;
  const pref = readPushPreference();
  if (!pref.enabled) return;
  if (pref.userId && pref.userId !== activeUserId) {
    await disableWebPush(null, false);
    return;
  }
  const push = await subscription();
  if (push && identity && pref.userId !== identity.id) {
    await register(push, pref.promos, identity);
    if (activeUserId !== identity.id || !readPushPreference().enabled) {
      await deviceRequest("DELETE", { token: push.endpoint }, null);
      return;
    }
    save({ ...readPushPreference(), userId: identity.id });
  } else if (!push) {
    save({ ...pref, enabled: false, userId: null });
  }
}
