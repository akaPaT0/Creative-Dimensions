"use client";

import { Bell, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import {
  disableWebPush, enableWebPush, pushPreferenceSnapshot, pushSupport, readPushPreference,
  setWebPromos, subscribePushPreference,
} from "@/app/lib/notify/browser";
import { useSupabaseAuth } from "@/app/lib/supabase/auth-client";

const DISMISSED = "cd_guest_push_dismissed";
const noop = () => () => {};
const button = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-white/90 hover:bg-white/10 disabled:opacity-50";
const supportMessages: Record<string, string> = {
  install: "On iPhone or iPad, use Share → Add to Home Screen, then open Creative Dimensions from there.",
  denied: "Allow notifications in your browser’s site settings to turn on push.",
  unsupported: "This browser doesn’t support push notifications.",
  unavailable: "Push notifications are currently unavailable.",
};

export default function NotificationSettings({ placement }: { placement: "account" | "order" | "guest" }) {
  const { session, isLoaded } = useSupabaseAuth();
  const identity = session ? { id: session.user.id, accessToken: session.access_token } : null;
  const snapshot = useSyncExternalStore(subscribePushPreference, pushPreferenceSnapshot, () => null);
  const pref = readPushPreference(snapshot);
  const support = useSyncExternalStore(noop, pushSupport, () => "loading");
  const [dismissed, setDismissed] = useState(false);
  const previouslyDismissed = useSyncExternalStore(noop, () => localStorage.getItem(DISMISSED) === "1", () => false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save notification settings.");
    } finally {
      setBusy(false);
    }
  }

  if (!isLoaded || support === "loading") return null;
  const alert = error && <p role="alert" className="mt-2 text-sm text-rose-300">{error}</p>;
  if (placement === "guest") {
    if (identity) return null;
    if (pref.enabled) return (
      <div className="mb-5 text-xs text-white/65">
        <button type="button" disabled={busy} onClick={() => void change(() => disableWebPush(null, false))}
          className="underline underline-offset-4 hover:text-white disabled:opacity-50">Turn off sales alerts</button>
        {alert}
      </div>
    );
    if (dismissed || previouslyDismissed || (support !== "supported" && support !== "install")) return null;
    return (
      <div className="mb-5 flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        {support === "supported" ? (
          <button type="button" disabled={busy} className="inline-flex items-center gap-2 text-sm text-[#FF8B64] hover:text-white disabled:opacity-50"
            onClick={() => void change(() => enableWebPush(null, true))}>
            <Bell size={15} aria-hidden="true" /> Get notified about sales
          </button>
        ) : <p className="max-w-sm text-xs text-white/65">{supportMessages.install}</p>}
        <button type="button" aria-label="Dismiss sales notifications invitation"
          onClick={() => { localStorage.setItem(DISMISSED, "1"); setDismissed(true); }}
          className="rounded p-1 text-white/55 hover:text-white"><X size={15} /></button>
        {alert}
      </div>
    );
  }

  if (!identity) return null;
  const enabled = pref.enabled && pref.userId === identity.id;
  if (placement === "order") {
    if (support === "unavailable" || support === "unsupported") return null;
    return (
      <div className="mt-4">
        {enabled ? <p className="text-sm text-white/60">Push updates are on for this browser.</p> : support === "supported" ? (
          <button type="button" className={button} disabled={busy}
            onClick={() => void change(() => enableWebPush(identity, pref.promos))}>
            <Bell size={16} aria-hidden="true" /> Get updates about this order
          </button>
        ) : <p className="text-sm text-white/65">{supportMessages[support]}</p>}
        {alert}
      </div>
    );
  }

  return (
    <section className="mt-4 max-w-2xl rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
      <h2 className="text-lg font-bold">Notifications</h2>
      <div className="mt-3 divide-y divide-white/10">
        <label className="flex items-center justify-between gap-4 py-3">
          <span><span className="block text-sm font-semibold">Push notifications</span>
            <span className="text-sm text-white/55">Order and liked-product updates on this browser.</span></span>
          <input type="checkbox" role="switch" checked={enabled} disabled={busy || (!enabled && support !== "supported")}
            className="h-5 w-5 shrink-0 accent-[#FF8B64]"
            onChange={(event) => void change(() => event.target.checked
              ? enableWebPush(identity, pref.promos) : disableWebPush(identity))} />
        </label>
        <label className="flex items-center justify-between gap-4 py-3">
          <span><span className="block text-sm font-semibold">Promos &amp; sales</span>
            <span className="text-sm text-white/55">Optional push alerts about sales and events.</span></span>
          <input type="checkbox" role="switch" checked={pref.promos} disabled={busy || (!enabled && support !== "supported")}
            className="h-5 w-5 shrink-0 accent-[#FF8B64]"
            onChange={(event) => void change(() => setWebPromos(event.target.checked, identity))} />
        </label>
      </div>
      {support !== "supported" && <p className="text-sm text-white/60">{supportMessages[support]}</p>}
      {alert}
    </section>
  );
}
