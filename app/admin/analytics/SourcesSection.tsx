"use client";

import { DataTable, Gate, Meter, Panel, Truncated, fmt, label, type Column, useAnalytics } from "./parts";

type Row = { name: string; sessions: number; visitors: number; orders: number; conversion: number };
type Sources = { truncated: boolean; total: number; sources: Row[]; inApp: Row[]; ai: Row[]; campaigns: Row[] };

function columns(first: string, max: number, name: (r: Row) => string = (r) => r.name): Column<Row>[] {
  return [
    {
      label: first,
      render: (r) => (
        <span className="block min-w-[140px]">
          <span className="text-white">{name(r)}</span>
          <Meter value={r.sessions} max={max} />
        </span>
      ),
    },
    { label: "Sessions", align: "right", render: (r) => fmt.n(r.sessions) },
    { label: "Visitors", align: "right", render: (r) => fmt.n(r.visitors) },
    { label: "Orders", align: "right", render: (r) => fmt.n(r.orders) },
    { label: "Conv.", align: "right", render: (r) => fmt.pct(r.conversion) },
  ];
}

function sourceName(r: Row) {
  const [source, medium] = r.name.split(" / ");
  return medium && medium !== "none" ? `${label(source)} / ${medium}` : label(source);
}

export default function SourcesSection({ query, reload }: { query: string; reload: number }) {
  const result = useAnalytics<Sources>("sources", query, reload);
  return (
    <Gate result={result}>
      {(d) => {
        const max = Math.max(1, ...d.sources.map((r) => r.sessions));
        return (
          <div className="space-y-4">
            <Truncated show={d.truncated} />
            <Panel title="Where visits came from" note={`${fmt.n(d.total)} sessions. Source / medium.`}>
              <DataTable rows={d.sources} rowKey={(r) => r.name} columns={columns("Source", max, sourceName)} />
            </Panel>
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="From AI chats" note="Clicked a link inside ChatGPT, Perplexity, Claude and others.">
                <DataTable
                  rows={d.ai}
                  rowKey={(r) => r.name}
                  columns={columns("AI", Math.max(1, ...d.ai.map((r) => r.sessions)), (r) => label(r.name))}
                  empty="No AI referrals in this range"
                />
              </Panel>
              <Panel title="In-app browsers" note="Opened inside Instagram, WhatsApp, TikTok and similar apps.">
                <DataTable
                  rows={d.inApp}
                  rowKey={(r) => r.name}
                  columns={columns("App", Math.max(1, ...d.inApp.map((r) => r.sessions)), (r) => label(r.name))}
                  empty="No in-app visits in this range"
                />
              </Panel>
            </div>
            <Panel title="Campaigns" note="Links tagged with utm_campaign.">
              <DataTable
                rows={d.campaigns}
                rowKey={(r) => r.name}
                columns={columns("Campaign", Math.max(1, ...d.campaigns.map((r) => r.sessions)))}
                empty="No tagged campaigns in this range"
              />
            </Panel>
          </div>
        );
      }}
    </Gate>
  );
}
