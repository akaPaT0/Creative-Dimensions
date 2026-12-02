"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EmptyState, ui } from "../ui";

/* ---------- data loading ---------- */

export type Loaded<T> = {
  loading: boolean;
  error: string | null;
  /** false when the analytics tables have not been created yet. */
  ready: boolean;
  data: T | null;
};

/** Loads /api/admin/analytics/<path>?<query>. Refetches when the path, query or `reload` changes. */
export function useAnalytics<T>(path: string | null, query: string, reload = 0): Loaded<T> {
  const url = path ? `/api/admin/analytics/${path}?${query}` : "";
  const key = `${url}#${reload}`;
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null; ready: boolean }>({
    key: "",
    data: null,
    error: null,
    ready: true,
  });

  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    fetch(url, { cache: "no-store", signal: ctrl.signal })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { ready?: boolean; error?: string };
        if (!res.ok) throw new Error(body.error || "Could not load analytics.");
        setState({ key, data: body as T, error: null, ready: body.ready !== false });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ key, data: null, error: e instanceof Error ? e.message : "Could not load analytics.", ready: true });
      });
    return () => ctrl.abort();
  }, [url, key]);

  if (!url) return { loading: false, error: null, ready: true, data: null };
  const current = state.key === key;
  return {
    loading: !current,
    error: current ? state.error : null,
    ready: current ? state.ready : true,
    data: current ? state.data : null,
  };
}

/** Loading, error and "no data yet" states shared by every section. */
export function Gate<T>({ result, children }: { result: Loaded<T>; children: (data: T) => ReactNode }) {
  if (result.error) return <p className={ui.error}>{result.error}</p>;
  if (!result.ready) return <NotReady />;
  if (result.loading || !result.data) return <Skeleton />;
  return <>{children(result.data)}</>;
}

export function NotReady() {
  return (
    <div className={ui.panel}>
      <EmptyState
        title="No analytics data yet"
        hint="Tracking isn't set up in the database yet. Visits, sources and bots will show here once it is."
      />
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className={`${ui.panel} h-20 animate-pulse`} />
      <div className={`${ui.panel} h-48 animate-pulse`} />
    </div>
  );
}

export function Truncated({ show }: { show?: boolean }) {
  if (!show) return null;
  return <p className={ui.note}>Showing the first part of a very busy range. Pick a shorter range for exact numbers.</p>;
}

/* ---------- formatting ---------- */

const intFmt = new Intl.NumberFormat("en-US");
const moneyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const fmt = {
  n: (v: number) => intFmt.format(v),
  money: (v: number) => moneyFmt.format(v),
  pct: (v: number) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`,
  seconds: (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return "–";
    if (v < 60) return `${Math.round(v)}s`;
    return `${Math.floor(v / 60)}m ${Math.round(v % 60)}s`;
  },
  dateTime: (iso: string | null | undefined) => {
    if (!iso) return "–";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? "–"
      : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(d);
  },
  time: (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? "–"
      : new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(d);
  },
  day: (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(y, m - 1, d));
  },
};

/** Short display names for stored codes. */
export function label(value: string | null | undefined) {
  if (!value) return "–";
  const known: Record<string, string> = {
    ai: "AI chat",
    shared_link: "Shared link",
    direct: "Direct",
    other: "Other",
    chatgpt: "ChatGPT",
    perplexity: "Perplexity",
    claude: "Claude",
    gemini: "Gemini",
    copilot: "Copilot",
    other_ai: "Other AI",
    web: "Website",
    app: "App",
    whatsapp: "WhatsApp",
    tiktok: "TikTok",
  };
  return known[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");
}

/* ---------- layout ---------- */

export function Panel({ title, note, children, actions }: { title: string; note?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className={`${ui.panel} overflow-hidden`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-white">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-white/40">{note}</p>}
        </div>
        {actions}
      </div>
      <div className="pt-3">{children}</div>
    </section>
  );
}

export type Column<R> = {
  label: string;
  render: (row: R) => ReactNode;
  align?: "right";
  className?: string;
};

export function DataTable<R>({
  columns,
  rows,
  rowKey,
  empty = "Nothing in this range",
  onRowClick,
}: {
  columns: Column<R>[];
  rows: R[];
  rowKey: (row: R, i: number) => string;
  empty?: string;
  onRowClick?: (row: R) => void;
}) {
  if (rows.length === 0) return <EmptyState title={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left text-sm ${columns.length > 3 ? "min-w-[520px]" : ""}`}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} className={`${ui.th} ${c.align === "right" ? "whitespace-nowrap text-right" : ""} ${c.className ?? ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey(row, i)}
              className={`${ui.row} ${onRowClick ? "cursor-pointer" : ""}`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td
                  key={c.label}
                  className={`${ui.td} ${c.align === "right" ? "whitespace-nowrap text-right tabular-nums" : ""} text-white/75 ${c.className ?? ""}`}
                >
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A thin inline bar used inside table cells. */
export function Meter({ value, max, color = "#FF8B64" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <span className="mt-1 block h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
      <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
    </span>
  );
}

/* ---------- charts (plain CSS bars; no chart library) ---------- */

export type Series = { key: string; label: string; color: string };

/** Daily stacked column chart. Each row is { day: "YYYY-MM-DD", [series.key]: number }. */
export function DailyBars({
  rows,
  series,
  height = 140,
}: {
  rows: ({ day: string } & Record<string, number | string>)[];
  series: Series[];
  height?: number;
}) {
  const totals = rows.map((r) => series.reduce((sum, s) => sum + (Number(r[s.key]) || 0), 0));
  const max = Math.max(1, ...totals);
  const ticks = rows.length > 1 ? [0, Math.floor((rows.length - 1) / 2), rows.length - 1] : [0];

  return (
    <div className="px-4 pb-4 sm:px-5">
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
          {series.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5 text-xs text-white/55">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-[2px]" style={{ height }} role="img" aria-label={`Daily ${series.map((s) => s.label).join(", ")}, peak ${max}`}>
        {rows.map((r, i) => {
          const tip = `${fmt.day(r.day)}: ${series.map((s) => `${s.label} ${Number(r[s.key]) || 0}`).join(", ")}`;
          return (
            <div key={r.day} className="group flex h-full min-w-0 flex-1 flex-col justify-end" title={tip}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px] group-hover:opacity-80" style={{ height: `${(totals[i] / max) * 100}%` }}>
                {series.map((s) => {
                  const v = Number(r[s.key]) || 0;
                  return v > 0 ? <div key={s.key} style={{ height: `${(v / (totals[i] || 1)) * 100}%`, backgroundColor: s.color }} /> : null;
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-white/35">
        {ticks.map((t) => (
          <span key={t}>{rows[t] ? fmt.day(rows[t].day) : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars for a short list (e.g. a funnel or a split). */
export function BarList({ items, color = "#FF8B64" }: { items: { label: ReactNode; value: number; sub?: ReactNode }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3 px-4 pb-4 sm:px-5">
      {items.map((it, i) => (
        <li key={i}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-white/75">{it.label}</span>
            <span className="shrink-0 tabular-nums text-white">
              {fmt.n(it.value)}
              {it.sub && <span className="ml-2 text-xs text-white/40">{it.sub}</span>}
            </span>
          </div>
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/[0.05]" aria-hidden="true">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(1, (it.value / max) * 100)}%`, backgroundColor: color }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
