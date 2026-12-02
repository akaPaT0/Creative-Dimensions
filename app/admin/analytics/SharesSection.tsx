"use client";

import { ui } from "../ui";
import { DataTable, Gate, Panel, fmt, label, useAnalytics } from "./parts";

type Share = {
  code: string;
  path: string;
  productSlug: string | null;
  channel: string | null;
  createdAt: string;
  opens: number;
  sessions: number;
  visitors: number;
  orders: { id: string; orderNumber: string; totalUSD: number; createdAt: string; items: { name: string; quantity: number; same: boolean | null }[] }[];
  sameQty: number;
  otherQty: number;
};

export default function SharesSection({
  query,
  reload,
  onOpenJourneys,
}: {
  query: string;
  reload: number;
  onOpenJourneys: (shareCode: string) => void;
}) {
  const result = useAnalytics<{ shares: Share[] }>("shares", query, reload);
  return (
    <Gate result={result}>
      {(d) => (
        <Panel
          title="Shared links"
          note="Links visitors shared from the site, created or opened in this range. Opens count all time."
        >
          <DataTable
            rows={d.shares}
            rowKey={(r) => r.code}
            empty="No shared links in this range"
            columns={[
              {
                label: "Link",
                render: (r) => (
                  <span className="block min-w-[160px]">
                    <span className="block max-w-[260px] truncate font-mono text-xs text-white" title={r.path}>
                      {r.productSlug || r.path}
                    </span>
                    <span className="text-[11px] text-white/40">
                      {r.code} · {fmt.dateTime(r.createdAt)}
                    </span>
                  </span>
                ),
              },
              { label: "Via", render: (r) => label(r.channel) },
              { label: "Opens", align: "right", render: (r) => fmt.n(r.opens) },
              { label: "Sessions", align: "right", render: (r) => fmt.n(r.sessions) },
              { label: "Orders", align: "right", render: (r) => fmt.n(r.orders.length) },
              {
                label: "Ordered",
                render: (r) =>
                  r.orders.length === 0 ? (
                    <span className="text-white/30">–</span>
                  ) : (
                    <span className="block min-w-[180px] text-xs">
                      {r.productSlug && (
                        <span className="mb-1 block text-white/50">
                          Same product {fmt.n(r.sameQty)} · Other {fmt.n(r.otherQty)}
                        </span>
                      )}
                      {r.orders.map((o) => (
                        <span key={o.id} className="block">
                          <span className="text-white">#{o.orderNumber}</span> {fmt.money(o.totalUSD)} ·{" "}
                          {o.items.map((it, i) => (
                            <span key={i} className={it.same ? "text-[#FF8B64]" : ""}>
                              {i > 0 ? ", " : ""}
                              {it.quantity}× {it.name}
                            </span>
                          ))}
                        </span>
                      ))}
                    </span>
                  ),
              },
              {
                label: "",
                render: (r) =>
                  r.sessions > 0 ? (
                    <button type="button" className={ui.btnSm} onClick={() => onOpenJourneys(r.code)}>
                      Journeys
                    </button>
                  ) : null,
              },
            ]}
          />
          <p className="px-4 pb-4 text-xs text-white/40 sm:px-5">Items in orange are the shared product.</p>
        </Panel>
      )}
    </Gate>
  );
}
