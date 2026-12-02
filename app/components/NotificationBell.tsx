"use client";

import Link from "next/link";
import { Bell, CheckCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sitePath, type InboxItem } from "@/app/lib/notify/contract";
import { authFetch, useSupabaseAuth } from "@/app/lib/supabase/auth-client";

const DESKTOP = "(min-width: 1024px)";
function subscribeDesktop(onChange: () => void) {
  const media = matchMedia(DESKTOP);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

type Inbox = { items: InboxItem[]; unread: number };
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function BellPanel() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const counterRequest = useRef(0);

  const refreshCount = useCallback(async () => {
    const sequence = ++counterRequest.current;
    try {
      const res = await authFetch("/api/notifications?limit=1", { cache: "no-store" });
      if (!res.ok) return;
      const data: Inbox = await res.json();
      if (sequence === counterRequest.current) setUnread(data.unread);
    } catch {
      // The inbox shows the error if the customer opens it.
    }
  }, []);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void refreshCount(); };
    const initial = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(initial); clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrap.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(request: { ids: string[] } | { all: true }) {
    const res = await authFetch("/api/notifications/read", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error("Couldn’t mark notifications as read.");
    const time = new Date().toISOString();
    const ids = "ids" in request ? new Set(request.ids) : null;
    setItems((rows) => rows.map((item) => !item.read_at && (!ids || ids.has(item.id)) ? { ...item, read_at: time } : item));
    await refreshCount();
  }

  async function load(before?: string) {
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ limit: "30" });
      if (before) query.set("before", before);
      const res = await authFetch(`/api/notifications?${query}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Couldn’t load notifications. Try again.");
      const data: Inbox = await res.json();
      setItems((rows) => before ? [...rows, ...data.items] : data.items);
      setMore(data.items.length === 30);
      setUnread(data.unread);
      const unseen = data.items.filter((item) => !item.read_at).map((item) => item.id);
      if (unseen.length) await markRead({ ids: unseen });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t load notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    setBusy(true);
    setError("");
    try {
      await markRead({ all: true });
    } catch {
      setError("Couldn’t mark notifications as read. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={wrap} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="shop-notifications"
        onClick={() => { setOpen(!open); if (!open && !busy) void load(); }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white transition hover:bg-white/10 lg:h-10 lg:w-10 lg:rounded-xl"
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-[#FF8B64] px-1 text-[10px] font-bold text-black">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <section id="shop-notifications" aria-label="Notifications" aria-busy={busy}
          className="fixed inset-x-4 top-[4.25rem] overflow-hidden rounded-2xl border border-white/15 bg-[#151518] text-white shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-96">
          <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <h2 className="font-semibold">Notifications</h2>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => void markAll()} disabled={busy || unread === 0}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF8B64] disabled:text-white/45">
                <CheckCheck size={15} aria-hidden="true" /> Mark all read
              </button>
              <button type="button" aria-label="Close notifications"
                onClick={() => { setOpen(false); trigger.current?.focus(); }}
                className="rounded p-1 text-white/60 hover:text-white"><X size={17} /></button>
            </div>
          </header>
          {error && <p role="alert" className="px-4 pt-3 text-sm text-rose-300">{error}</p>}
          <div className="max-h-[min(55dvh,24rem)] overflow-y-auto">
            {items.length === 0 && (
              <p className="px-4 py-6 text-sm text-white/55">{busy ? "Loading notifications…" : error ? (
                <button type="button" onClick={() => void load()} className="text-[#FF8B64]">Try again</button>
              ) : "No notifications yet."}</p>
            )}
            <ul className="divide-y divide-white/10">
              {items.map((item) => {
                const href = sitePath(item.url);
                const content = <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{item.title}</span>
                    {!item.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF8B64]" aria-label="Unread" />}
                  </div>
                  <p className="mt-0.5 text-sm text-white/70">{item.body}</p>
                  <time dateTime={item.created_at} className="mt-1 block text-xs text-white/45">{date.format(new Date(item.created_at))}</time>
                </>;
                return <li key={item.id}>{href ? (
                  <Link href={href} prefetch={false} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-white/5">{content}</Link>
                ) : <div className="px-4 py-3">{content}</div>}</li>;
              })}
            </ul>
            {more && <button type="button" disabled={busy} onClick={() => void load(items.at(-1)?.created_at)}
              className="w-full border-t border-white/10 py-3 text-sm font-semibold text-[#FF8B64] hover:bg-white/5 disabled:opacity-50">
              Load older notifications
            </button>}
          </div>
        </section>
      )}
    </div>
  );
}

export default function NotificationBell({ mobile = false }: { mobile?: boolean }) {
  const { user } = useSupabaseAuth();
  const desktop = useSyncExternalStore(subscribeDesktop, () => matchMedia(DESKTOP).matches, () => false);
  return user && desktop !== mobile ? <BellPanel key={user.id} /> : null;
}
