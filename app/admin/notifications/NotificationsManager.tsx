"use client";

import Image from "next/image";
import { Bell, RefreshCw, Send, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { httpsUrl, parseAnnouncement, sitePath, type Announcement, type Broadcast } from "@/app/lib/notify/contract";
import { authFetch } from "@/app/lib/supabase/auth-client";
import { ui } from "../ui";

const endpoint = "/api/admin/notifications";
const platformNames = { all: "App and web", app: "Android app", web: "Website" };
const initial = { kind: "promo", title: "", body: "", url: "", image_url: "", audience: { platform: "all", liked_product_id: null } } satisfies Announcement;
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function NotificationsManager({ products }: { products: { id: string; name: string }[] }) {
  const [draft, setDraft] = useState<Announcement>(initial);
  const [history, setHistory] = useState<Broadcast[] | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [busy, setBusy] = useState<"test" | "send" | "order-test" | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [orderTestFeedback, setOrderTestFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [brokenImage, setBrokenImage] = useState("");
  const current = parseAnnouncement(draft);
  const pathInvalid = Boolean(draft.url && !sitePath(draft.url));
  const image = httpsUrl(draft.image_url, 1024)?.href ?? sitePath(draft.image_url);
  const imageInvalid = Boolean(draft.image_url && !image);
  const sending = history?.some((row) => row.status === "sending") ?? false;

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await authFetch(endpoint, { cache: "no-store", signal });
      if (!res.ok) throw new Error("History is temporarily unavailable.");
      const data: { history: Broadcast[] } = await res.json();
      if (signal?.aborted) return;
      setHistory(data.history);
      setHistoryError("");
    } catch {
      if (!signal?.aborted) setHistoryError("Couldn’t load broadcast history. Try again.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initial = setTimeout(() => void loadHistory(controller.signal), 0);
    return () => { clearTimeout(initial); controller.abort(); };
  }, [loadHistory]);

  useEffect(() => {
    if (!sending) return;
    const controller = new AbortController();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void loadHistory(controller.signal); }, 5000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [loadHistory, sending]);

  function edit(next: Partial<Announcement>) {
    setDraft((previous) => ({ ...previous, ...next }));
    setConfirmation(false);
  }

  async function send(test: boolean) {
    if (!current || busy) return;
    setBusy(test ? "test" : "send");
    setFeedback(null);
    try {
      const res = await authFetch(test ? `${endpoint}?test=1` : endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(current),
      });
      const data: { error?: string; device_count: number } = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn’t send the notification.");
      if (test) {
        setFeedback({ error: false, text: data.device_count
          ? `Test queued for ${data.device_count} of your device${data.device_count === 1 ? "" : "s"}.`
          : "No active devices are registered to your account." });
      } else {
        setFeedback({ error: false, text: `Broadcast queued for ${data.device_count} push device${data.device_count === 1 ? "" : "s"} and matching inboxes.` });
        setConfirmation(false);
        await loadHistory();
      }
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Couldn’t send the notification." });
    } finally {
      setBusy(null);
    }
  }

  async function testAdminOrder() {
    if (busy) return;
    setBusy("order-test");
    setOrderTestFeedback(null);
    try {
      const res = await authFetch(`${endpoint}?test=admin-order`, { method: "POST" });
      const data: { error?: string; device_count: number; sent_count: number } = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn’t send the test.");
      if (!data.device_count) {
        throw new Error("No Android device registered. Open the shop app, sign in as admin, and enable notifications.");
      }
      if (!data.sent_count) throw new Error("Android push did not accept the test. Reopen the app and try again.");
      setOrderTestFeedback({
        error: false,
        text: `Android push accepted the test for ${data.sent_count} of ${data.device_count} registered devices. Check your phone.`,
      });
    } catch (error) {
      setOrderTestFeedback({ error: true, text: error instanceof Error ? error.message : "Couldn’t send the test." });
    } finally {
      setBusy(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation) void send(false);
    else setConfirmation(true);
  }

  return (
    <div className="space-y-6">
      <section className={ui.panelPad} aria-label="Admin order alerts">
        <h2 className="text-sm font-semibold">Admin order alerts</h2>
        <p className="mt-2 text-sm text-white/65">
          Test the order alert on your signed-in Android devices. No order is created and no customers are notified.
        </p>
        <button type="button" className={`mt-4 ${ui.btn}`} disabled={Boolean(busy)} onClick={() => void testAdminOrder()}>
          <Smartphone size={16} aria-hidden="true" /> {busy === "order-test" ? "Sending test…" : "Test Android order alert"}
        </button>
        {orderTestFeedback && <p role={orderTestFeedback.error ? "alert" : "status"} className={`mt-4 ${orderTestFeedback.error ? ui.error : ui.success}`}>{orderTestFeedback.text}</p>}
      </section>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={submit} className={ui.panelPad}>
          <fieldset disabled={Boolean(busy)} className="grid gap-4 sm:grid-cols-2">
            <label className={ui.label}>Kind
              <select value={draft.kind} onChange={(e) => edit({ kind: e.target.value === "event" ? "event" : "promo" })}
                className={`mt-1.5 ${ui.select}`}>
                <option value="promo">Promo</option><option value="event">Event</option>
              </select>
            </label>
            <label className={ui.label}>Platform
              <select value={draft.audience.platform} onChange={(e) => edit({ audience: { ...draft.audience, platform: e.target.value as Announcement["audience"]["platform"] } })}
                className={`mt-1.5 ${ui.select}`}>
                {Object.entries(platformNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className={`sm:col-span-2 ${ui.label}`}>Audience
              <select value={draft.audience.liked_product_id ?? ""}
                onChange={(e) => edit({ audience: { ...draft.audience, liked_product_id: e.target.value || null } })}
                className={`mt-1.5 ${ui.select}`}>
                <option value="">Everyone on the selected platform</option>
                {products.map((product) => <option key={product.id} value={product.id}>Liked {product.name} ({product.id})</option>)}
              </select>
            </label>
            <label className={`sm:col-span-2 ${ui.label}`}>Title
              <input required maxLength={80} value={draft.title} className={`mt-1.5 ${ui.input}`}
                onChange={(e) => edit({ title: e.target.value })} />
            </label>
            <label className={`sm:col-span-2 ${ui.label}`}>Message
              <textarea required maxLength={240} rows={3} value={draft.body} className={`mt-1.5 ${ui.input}`}
                onChange={(e) => edit({ body: e.target.value })} />
            </label>
            <label className={ui.label}>Shop link
              <input maxLength={512} placeholder="/shop" value={draft.url ?? ""} className={`mt-1.5 ${ui.input}`}
                aria-invalid={pathInvalid} onChange={(e) => edit({ url: e.target.value })} />
              {pathInvalid && <span className="mt-1 block normal-case tracking-normal text-rose-300">Enter a shop path such as /shop/christmas.</span>}
            </label>
            <label className={ui.label}>Image URL <span className="font-normal">(optional)</span>
              <input maxLength={1024} placeholder="https://…" value={draft.image_url ?? ""} className={`mt-1.5 ${ui.input}`}
                aria-invalid={imageInvalid} onChange={(e) => edit({ image_url: e.target.value })} />
              {imageInvalid && <span className="mt-1 block normal-case tracking-normal text-rose-300">Enter an HTTPS image URL or a shop image path.</span>}
            </label>
          </fieldset>
          {confirmation && (
            <p className="mt-4 text-sm text-white/70">
              Send this announcement to {draft.audience.liked_product_id ? "people who liked the selected product" : "everyone"} on {platformNames[draft.audience.platform]}?
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className={ui.btn} disabled={!current || Boolean(busy)} onClick={() => void send(true)}>
              <Smartphone size={16} aria-hidden="true" /> {busy === "test" ? "Sending test…" : "Send test to my devices"}
            </button>
            <button type="submit" className={ui.btnPrimary} disabled={!current || Boolean(busy)}>
              <Send size={16} aria-hidden="true" /> {busy === "send" ? "Sending…" : confirmation ? "Confirm send" : "Send"}
            </button>
            {confirmation && <button type="button" disabled={Boolean(busy)} className={ui.btn} onClick={() => setConfirmation(false)}>Cancel</button>}
          </div>
          {feedback && <p role={feedback.error ? "alert" : "status"} className={`mt-4 ${feedback.error ? ui.error : ui.success}`}>{feedback.text}</p>}
        </form>
        <section className={ui.panelPad} aria-label="Live preview">
          <h2 className="text-sm font-semibold text-white/65">Live preview</h2>
          <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#232326]">
            <div className="p-4">
              <span className="flex items-center gap-2 text-xs text-white/65"><Bell size={14} aria-hidden="true" /> Creative Dimensions</span>
              <p className="mt-2 break-words text-sm font-bold">{draft.title || "Notification title"}</p>
              <p className="mt-1 break-words text-sm text-white/70">{draft.body || "Notification message"}</p>
              <p className="mt-2 break-all text-xs text-[#FF8B64]">{current?.url || "/shop"}</p>
            </div>
            {image && image !== brokenImage && <Image src={image} alt="" width={640} height={320} unoptimized
              className="aspect-[2/1] w-full object-cover" onError={() => setBrokenImage(image)} />}
          </div>
          {image && image === brokenImage && <p className="mt-2 text-xs text-white/55">The preview couldn’t load this image. Use an image hosted on the shop or its storage.</p>}
        </section>
      </div>
      <section className={ui.panel}>
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-sm font-semibold">Broadcast history</h2>
          <button type="button" onClick={() => void loadHistory()} className={ui.btnSm}><RefreshCw size={14} aria-hidden="true" /> Refresh</button>
        </div>
        {historyError && <p role="alert" className={`mx-4 mb-4 ${ui.error}`}>{historyError}</p>}
        {history && history.length > 0 ? <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead><tr className="border-t border-white/10">
              {["Announcement", "Date", "Audience", "Status", "Devices", "Sent", "Failed"].map((label) => <th key={label} scope="col" className={ui.th}>{label}</th>)}
            </tr></thead>
            <tbody>
              {history.map((row) => <tr key={row.id} className={ui.row}>
                <td className={ui.td}><span className="font-medium">{row.title}</span><span className="mt-1 block text-xs capitalize text-white/50">{row.kind}</span></td>
                <td className={ui.td}><time dateTime={row.created_at}>{date.format(new Date(row.created_at))}</time></td>
                <td className={ui.td}>{platformNames[row.audience.platform]}{row.audience.liked_product_id && <span className="mt-1 block text-xs text-white/50">Liked {row.audience.liked_product_id}</span>}</td>
                <td className={`${ui.td} capitalize`}>{row.status}</td>
                <td className={ui.td}>{row.device_count}</td><td className={ui.td}>{row.sent_count}</td><td className={ui.td}>{row.failed_count}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : !historyError && <p className="px-4 pb-4 text-sm text-white/50">{history ? "No broadcasts yet." : "Loading history…"}</p>}
      </section>
    </div>
  );
}
