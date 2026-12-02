"use client";

import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, X } from "lucide-react";
import { EmptyState, FilterChips, ui } from "../ui";
import { DataTable, Gate, Panel, fmt, label, useAnalytics } from "./parts";

export type JourneyFilter = { only: "" | "ordered" | "share" | "ai" | "bots"; share: string; page: number; sessionId: string };

type Session = {
  id: string;
  visitor_id: string;
  started_at: string;
  last_at: string;
  source: string;
  medium: string | null;
  ai_source: string | null;
  referrer: string | null;
  landing_path: string | null;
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

type Detail = {
  found: boolean;
  session: Session;
  visitor: {
    first_seen: string;
    first_source: string | null;
    first_medium: string | null;
    first_landing: string | null;
    first_share_code: string | null;
    user_id: string | null;
    session_count: number;
    order_count: number;
  } | null;
  visitorSessions: Pick<Session, "id" | "started_at" | "source" | "ai_source" | "share_code" | "platform" | "page_count" | "ordered" | "landing_path">[];
  events: { id: number; at: string; type: string; path: string | null; product_slug: string | null; props: Record<string, unknown> }[];
  eventsTruncated: boolean;
  orders: { id: string; orderNumber: string; status: string; createdAt: string; totalUSD: number; items: { name: string; quantity: number }[] }[];
};

function sourceText(s: Pick<Session, "source" | "ai_source" | "share_code">) {
  if (s.ai_source) return `AI · ${label(s.ai_source)}`;
  if (s.share_code) return `Shared link · ${s.share_code}`;
  return label(s.source);
}

function where(s: Session) {
  return [s.city, s.country].filter(Boolean).join(", ") || "–";
}

function str(v: unknown) {
  return typeof v === "string" || typeof v === "number" ? String(v) : "";
}

function money(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== "" ? fmt.money(n) : "";
}

/** Plain-language line for one event in the timeline. */
function describe(e: Detail["events"][number]): { title: string; detail: string } {
  const p = e.props || {};
  const slug = e.product_slug || str(p.slug);
  switch (e.type) {
    case "page_view":
      return { title: "Opened page", detail: [e.path, str(p.title)].filter(Boolean).join(" · ") };
    case "product_view":
      return { title: "Viewed product", detail: [str(p.name) || slug, money(p.price_usd)].filter(Boolean).join(" · ") };
    case "product_time":
      return { title: "Time on product", detail: `${fmt.seconds(Number(p.seconds) || 0)} on ${slug}` };
    case "option_select":
      return { title: "Picked an option", detail: `${str(p.option)}: ${str(p.value)}` };
    case "search":
      return { title: `Searched “${str(p.query)}”`, detail: `${str(p.results) || 0} results` };
    case "add_to_cart":
      return { title: "Added to cart", detail: [`${str(p.qty) || 1}× ${slug}`, str(p.option), money(p.price_usd)].filter(Boolean).join(" · ") };
    case "remove_from_cart":
      return { title: "Removed from cart", detail: `${str(p.qty) || 1}× ${slug}` };
    case "cart_view":
      return { title: "Opened cart", detail: [str(p.items) && `${str(p.items)} items`, money(p.subtotal_usd)].filter(Boolean).join(" · ") };
    case "checkout_start":
      return { title: "Started checkout", detail: [str(p.items) && `${str(p.items)} items`, money(p.total_usd)].filter(Boolean).join(" · ") };
    case "order_placed":
      return { title: `Placed order #${str(p.order_number)}`, detail: money(p.total_usd) };
    case "share_created":
      return { title: "Shared a link", detail: [str(p.path) || e.path, label(str(p.channel))].filter(Boolean).join(" · ") };
    case "share_open":
      return { title: "Opened a shared link", detail: str(p.code) };
    case "contact_click":
      return { title: "Tapped contact", detail: label(str(p.channel)) };
    case "sign_up":
      return { title: "Signed up", detail: str(p.method) };
    case "sign_in":
      return { title: "Signed in", detail: str(p.method) };
    case "outbound_click":
      return { title: "Left the site", detail: str(p.url) };
    default:
      return { title: label(e.type), detail: e.path || "" };
  }
}

function offset(startIso: string, iso: string) {
  const s = Math.max(0, Math.round((Date.parse(iso) - Date.parse(startIso)) / 1000));
  const m = Math.floor(s / 60);
  return `+${m}:${String(s % 60).padStart(2, "0")}`;
}

export default function JourneysSection({
  query,
  reload,
  filter,
  onFilter,
}: {
  query: string;
  reload: number;
  filter: JourneyFilter;
  onFilter: (next: JourneyFilter) => void;
}) {
  if (filter.sessionId) {
    return <JourneyDetail id={filter.sessionId} reload={reload} onBack={() => onFilter({ ...filter, sessionId: "" })} onOpen={(id) => onFilter({ ...filter, sessionId: id })} />;
  }
  return <JourneyList query={query} reload={reload} filter={filter} onFilter={onFilter} />;
}

function JourneyList({ query, reload, filter, onFilter }: { query: string; reload: number; filter: JourneyFilter; onFilter: (next: JourneyFilter) => void }) {
  const extra = new URLSearchParams({ page: String(filter.page) });
  if (filter.only) extra.set("only", filter.only);
  if (filter.share) extra.set("share", filter.share);
  const result = useAnalytics<{ page: number; pageSize: number; total: number; sessions: Session[] }>(
    "journeys",
    `${query}&${extra.toString()}`,
    reload
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips<JourneyFilter["only"]>
          value={filter.only}
          onChange={(only) => onFilter({ ...filter, only, page: 1 })}
          options={[
            { value: "", label: "All" },
            { value: "ordered", label: "Ordered" },
            { value: "share", label: "From a share" },
            { value: "ai", label: "From AI" },
            { value: "bots", label: "Bots" },
          ]}
        />
        {filter.share && (
          <button type="button" className={ui.btnSm} onClick={() => onFilter({ ...filter, share: "", page: 1 })}>
            Share {filter.share} <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>

      <Gate result={result}>
        {(d) => {
          const pages = Math.max(1, Math.ceil(d.total / d.pageSize));
          return (
            <Panel title="Sessions" note={`${fmt.n(d.total)} in this range, newest first. Tap one to see the journey.`}>
              <DataTable
                rows={d.sessions}
                rowKey={(r) => r.id}
                onRowClick={(r) => onFilter({ ...filter, sessionId: r.id })}
                empty="No sessions match"
                columns={[
                  { label: "Started", render: (r) => <span className="whitespace-nowrap text-xs">{fmt.dateTime(r.started_at)}</span> },
                  { label: "Source", render: (r) => sourceText(r) },
                  {
                    label: "Landing",
                    render: (r) => (
                      <span className="block max-w-[200px] truncate font-mono text-xs" title={r.landing_path || ""}>
                        {r.landing_path || "–"}
                      </span>
                    ),
                  },
                  { label: "Pages", align: "right", render: (r) => fmt.n(r.page_count) },
                  { label: "Device", render: (r) => <span className="text-xs">{[label(r.device), label(r.platform)].join(" · ")}</span> },
                  { label: "Where", render: (r) => <span className="text-xs">{where(r)}</span> },
                  {
                    label: "Order",
                    render: (r) =>
                      r.ordered || (r.order_ids?.length ?? 0) > 0 ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Ordered</span>
                      ) : null,
                  },
                ]}
              />
              {pages > 1 && (
                <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3 sm:px-5">
                  <button type="button" className={ui.btnSm} disabled={d.page <= 1} onClick={() => onFilter({ ...filter, page: d.page - 1 })}>
                    <ChevronLeft size={14} aria-hidden="true" /> Newer
                  </button>
                  <span className="text-xs tabular-nums text-white/45">
                    Page {d.page} of {pages}
                  </span>
                  <button type="button" className={ui.btnSm} disabled={d.page >= pages} onClick={() => onFilter({ ...filter, page: d.page + 1 })}>
                    Older <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </Panel>
          );
        }}
      </Gate>
    </div>
  );
}

function JourneyDetail({ id, reload, onBack, onOpen }: { id: string; reload: number; onBack: () => void; onOpen: (id: string) => void }) {
  const result = useAnalytics<Detail>(`journeys/${encodeURIComponent(id)}`, "", reload);
  return (
    <div className="space-y-4">
      <button type="button" className={ui.btnSm} onClick={onBack}>
        <ArrowLeft size={14} aria-hidden="true" /> All sessions
      </button>
      <Gate result={result}>
        {(d) => {
          if (!d.found) return <div className={ui.panel}><EmptyState title="Session not found" /></div>;
          const s = d.session;
          return (
            <div className="space-y-4">
              <Panel title={`Session · ${fmt.dateTime(s.started_at)}`} note={`${sourceText(s)}${s.bot_suspect ? " · suspected bot" : ""}`}>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-4 text-sm sm:grid-cols-4 sm:px-5">
                  {[
                    ["Landing", s.landing_path || "–"],
                    ["Referrer", s.referrer || "–"],
                    ["Device", [label(s.device), s.os, s.browser].filter(Boolean).join(" · ")],
                    ["Platform", label(s.platform)],
                    ["Where", where(s)],
                    ["In-app", label(s.in_app)],
                    ["Campaign", s.utm_campaign || "–"],
                    ["Length", offset(s.started_at, s.last_at).slice(1)],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/35">{k}</dt>
                      <dd className="mt-0.5 truncate text-white/80" title={v}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>

              {d.orders.length > 0 && (
                <Panel title="Orders from this session">
                  <ul className="divide-y divide-white/[0.06]">
                    {d.orders.map((o) => (
                      <li key={o.id} className="px-4 py-3 text-sm sm:px-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-white">#{o.orderNumber}</span>
                          <span className="tabular-nums text-white">{fmt.money(o.totalUSD)}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-white/45">
                          {fmt.dateTime(o.createdAt)} · {label(o.status)} · {o.items.map((it) => `${it.quantity}× ${it.name}`).join(", ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <p className="px-4 pb-4 sm:px-5">
                    <Link href="/admin?tab=orders" className="text-xs font-semibold text-[#FF8B64] hover:underline">
                      Open orders
                    </Link>
                  </p>
                </Panel>
              )}

              <Panel title="Timeline" note={`${d.events.length} steps${d.eventsTruncated ? " (first 500)" : ""}`}>
                {d.events.length === 0 ? (
                  <EmptyState title="No steps recorded" />
                ) : (
                  <ol className="relative mx-4 mb-4 border-l border-white/10 sm:mx-5">
                    {d.events.map((e) => {
                      const { title, detail } = describe(e);
                      const key = e.type === "order_placed" ? "bg-emerald-400" : e.type === "add_to_cart" || e.type === "checkout_start" ? "bg-[#FF8B64]" : "bg-white/30";
                      return (
                        <li key={e.id} className="relative pb-3 pl-4 last:pb-0">
                          <span className={`absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full ${key}`} aria-hidden="true" />
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-sm font-medium text-white">{title}</span>
                            <span className="text-[11px] tabular-nums text-white/35">
                              {fmt.time(e.at)} · {offset(s.started_at, e.at)}
                            </span>
                          </div>
                          {detail && <p className="break-all text-xs text-white/50">{detail}</p>}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </Panel>

              <Panel
                title="This visitor"
                note={
                  d.visitor
                    ? `First seen ${fmt.dateTime(d.visitor.first_seen)} via ${label(d.visitor.first_source)}${d.visitor.user_id ? " · signed in" : ""} · ${fmt.n(d.visitor.session_count)} sessions · ${fmt.n(d.visitor.order_count)} orders`
                    : undefined
                }
              >
                <DataTable
                  rows={d.visitorSessions}
                  rowKey={(r) => r.id}
                  onRowClick={(r) => r.id !== s.id && onOpen(r.id)}
                  columns={[
                    {
                      label: "Started",
                      render: (r) => (
                        <span className={`whitespace-nowrap text-xs ${r.id === s.id ? "font-semibold text-[#FF8B64]" : ""}`}>
                          {fmt.dateTime(r.started_at)}
                          {r.id === s.id ? " · this one" : ""}
                        </span>
                      ),
                    },
                    { label: "Source", render: (r) => sourceText(r) },
                    { label: "Landing", render: (r) => <span className="block max-w-[200px] truncate font-mono text-xs">{r.landing_path || "–"}</span> },
                    { label: "Pages", align: "right", render: (r) => fmt.n(r.page_count) },
                    { label: "Order", render: (r) => (r.ordered ? <span className="text-xs text-emerald-300">Ordered</span> : null) },
                  ]}
                />
              </Panel>
            </div>
          );
        }}
      </Gate>
    </div>
  );
}
