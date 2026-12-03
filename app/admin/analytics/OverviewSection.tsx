"use client";

import { StatStrip } from "../ui";
import { DailyBars, DataTable, Gate, Panel, Truncated, fmt, label, useAnalytics } from "./parts";

type Overview = {
  truncated: boolean;
  totals: {
    visitors: number;
    sessions: number;
    newVisitors: number;
    returningVisitors: number;
    orders: number;
    quoteStarts: number;
    orderedSessions: number;
    conversion: number;
    revenueUSD: number;
    botSessions: number;
    suspectHits: number;
  };
  daily: { day: string; visitors: number; sessions: number; orders: number }[];
  platforms: { platform: string; sessions: number; visitors: number; orders: number }[];
};

export default function OverviewSection({ query, reload }: { query: string; reload: number }) {
  const result = useAnalytics<Overview>("overview", query, reload);
  return (
    <Gate result={result}>
      {(d) => (
        <div className="space-y-4">
          <StatStrip
            items={[
              { label: "Visitors", value: fmt.n(d.totals.visitors), accent: true },
              { label: "Sessions", value: fmt.n(d.totals.sessions) },
              { label: "New", value: fmt.n(d.totals.newVisitors) },
              { label: "Returning", value: fmt.n(d.totals.returningVisitors) },
            ]}
          />
          <StatStrip
            items={[
              { label: "Orders", value: fmt.n(d.totals.orders), accent: true },
              { label: "Conversion", value: fmt.pct(d.totals.conversion) },
              { label: "Revenue", value: fmt.money(d.totals.revenueUSD) },
              { label: "Bot sessions", value: fmt.n(d.totals.botSessions) },
            ]}
          />
          <Panel title="Quote starts" note="Taps that open WhatsApp from the quote form, not messages sent.">
            <p className="pb-3 text-2xl font-semibold">{fmt.n(d.totals.quoteStarts)}</p>
          </Panel>
          <Truncated show={d.truncated} />

          <Panel title="Visitors per day" note="People, not bots. Hover a bar for the numbers.">
            <DailyBars rows={d.daily} series={[{ key: "visitors", label: "Visitors", color: "#FF8B64" }]} />
          </Panel>
          <Panel title="Orders per day" note="Orders that came from a tracked visit.">
            <DailyBars rows={d.daily} series={[{ key: "orders", label: "Orders", color: "#34D399" }]} height={80} />
          </Panel>

          <Panel title="Website vs app">
            <DataTable
              rows={d.platforms}
              rowKey={(r) => r.platform}
              columns={[
                { label: "Platform", render: (r) => label(r.platform) },
                { label: "Visitors", align: "right", render: (r) => fmt.n(r.visitors) },
                { label: "Sessions", align: "right", render: (r) => fmt.n(r.sessions) },
                { label: "Orders", align: "right", render: (r) => fmt.n(r.orders) },
              ]}
            />
          </Panel>
          <p className="text-xs text-white/40">
            Conversion = sessions with an order ÷ sessions. Revenue counts tracked orders that aren&rsquo;t cancelled or refunded.
          </p>
        </div>
      )}
    </Gate>
  );
}
