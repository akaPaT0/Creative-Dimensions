"use client";

import { StatStrip } from "../ui";
import { DailyBars, DataTable, Gate, Meter, Panel, Truncated, fmt, useAnalytics } from "./parts";

type Bots = {
  truncated: boolean;
  total: number;
  kinds: { kind: string; hits: number }[];
  daily: ({ day: string } & Record<string, number>)[];
  bots: { name: string; operator: string; kind: string; hits: number; last: string }[];
  trainingPages: { path: string; hits: number }[];
  live: { at: string; bot_name: string; operator: string | null; path: string; country: string | null }[];
  previews: { path: string; hits: number; last: string; apps: { name: string; hits: number }[] }[];
  suspect: { sessions: number; hits: number };
};

export const KINDS: Record<string, { label: string; color: string }> = {
  ai_training: { label: "AI training", color: "#FF8B64" },
  ai_live: { label: "AI live lookup", color: "#FBBF24" },
  ai_search: { label: "AI search", color: "#A78BFA" },
  link_preview: { label: "Link preview", color: "#34D399" },
  search: { label: "Search engine", color: "#60A5FA" },
  seo: { label: "SEO tool", color: "#94A3B8" },
  other_bot: { label: "Other bot", color: "#64748B" },
  suspect: { label: "Suspected bot", color: "#F87171" },
};

const kindLabel = (k: string) => KINDS[k]?.label ?? k;

export default function BotsSection({ query, reload }: { query: string; reload: number }) {
  const result = useAnalytics<Bots>("bots", query, reload);
  return (
    <Gate result={result}>
      {(d) => {
        const ai = d.kinds.filter((k) => k.kind.startsWith("ai_")).reduce((a, k) => a + k.hits, 0);
        const series = d.kinds
          .filter((k) => k.hits > 0)
          .map((k) => ({ key: k.kind, label: kindLabel(k.kind), color: KINDS[k.kind]?.color ?? "#64748B" }));
        const maxPage = Math.max(1, ...d.trainingPages.map((p) => p.hits));
        const maxBot = Math.max(1, ...d.bots.map((b) => b.hits));
        return (
          <div className="space-y-4">
            <StatStrip
              items={[
                { label: "Bot hits", value: fmt.n(d.total) },
                { label: "AI bots", value: fmt.n(ai), accent: true },
                { label: "Link previews", value: fmt.n(d.kinds.find((k) => k.kind === "link_preview")?.hits ?? 0) },
                { label: "Suspected bots", value: fmt.n(d.suspect.hits + d.suspect.sessions) },
              ]}
            />
            <Truncated show={d.truncated} />

            <Panel title="Bot hits per day" note="Only the country filter applies to bots.">
              {series.length ? (
                <DailyBars rows={d.daily} series={series} />
              ) : (
                <p className="px-5 pb-6 text-sm text-white/45">No bot visits in this range.</p>
              )}
            </Panel>

            <Panel title="By bot">
              <DataTable
                rows={d.bots}
                rowKey={(r) => `${r.name}|${r.kind}`}
                columns={[
                  {
                    label: "Bot",
                    render: (r) => (
                      <span className="block min-w-[140px]">
                        <span className="text-white">{r.name}</span>
                        {r.operator && <span className="ml-1.5 text-xs text-white/40">{r.operator}</span>}
                        <Meter value={r.hits} max={maxBot} color={KINDS[r.kind]?.color} />
                      </span>
                    ),
                  },
                  { label: "Kind", render: (r) => kindLabel(r.kind) },
                  { label: "Hits", align: "right", render: (r) => fmt.n(r.hits) },
                  { label: "Last seen", render: (r) => <span className="whitespace-nowrap text-xs">{fmt.dateTime(r.last)}</span> },
                ]}
                empty="No bot visits in this range"
              />
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Pages taken by AI training bots" note="GPTBot, ClaudeBot, CCBot and others collecting pages to train models.">
                <DataTable
                  rows={d.trainingPages}
                  rowKey={(r) => r.path}
                  columns={[
                    {
                      label: "Page",
                      render: (r) => (
                        <span className="block max-w-[320px] truncate font-mono text-xs text-white" title={r.path}>
                          {r.path}
                          <Meter value={r.hits} max={maxPage} />
                        </span>
                      ),
                    },
                    { label: "Hits", align: "right", render: (r) => fmt.n(r.hits) },
                  ]}
                  empty="No AI training bots in this range"
                />
              </Panel>

              <Panel title="AI live lookups" note="Someone asked an AI assistant about this page, and it fetched it right then.">
                <DataTable
                  rows={d.live}
                  rowKey={(r, i) => `${r.at}|${i}`}
                  columns={[
                    { label: "When", render: (r) => <span className="whitespace-nowrap text-xs">{fmt.dateTime(r.at)}</span> },
                    { label: "Page", render: (r) => <span className="block max-w-[220px] truncate font-mono text-xs text-white" title={r.path}>{r.path}</span> },
                    { label: "AI", render: (r) => r.operator || r.bot_name },
                  ]}
                  empty="No live AI lookups in this range"
                />
              </Panel>
            </div>

            <Panel title="Link previews" note="A link to this page was pasted in WhatsApp, Instagram, Facebook, Telegram or similar.">
              <DataTable
                rows={d.previews}
                rowKey={(r) => r.path}
                columns={[
                  { label: "Page", render: (r) => <span className="block max-w-[320px] truncate font-mono text-xs text-white" title={r.path}>{r.path}</span> },
                  { label: "Apps", render: (r) => <span className="text-xs">{r.apps.map((a) => `${a.name} ${a.hits}`).join(", ")}</span> },
                  { label: "Previews", align: "right", render: (r) => fmt.n(r.hits) },
                  { label: "Last", render: (r) => <span className="whitespace-nowrap text-xs">{fmt.dateTime(r.last)}</span> },
                ]}
                empty="No link previews in this range"
              />
            </Panel>

            <p className="text-xs text-white/40">
              Suspected bots: {fmt.n(d.suspect.hits)} server hits with bot-like signs and {fmt.n(d.suspect.sessions)} browser
              sessions that looked automated. They are left out of the visitor numbers.
            </p>
          </div>
        );
      }}
    </Gate>
  );
}
