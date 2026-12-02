"use client";

import { BarList, DataTable, Gate, Meter, Panel, Truncated, fmt, useAnalytics } from "./parts";

type Products = {
  truncated: boolean;
  products: {
    slug: string;
    name: string;
    views: number;
    viewers: number;
    avgSeconds: number | null;
    addToCart: number;
    cartQty: number;
    orderedQty: number;
    cartRate: number;
  }[];
  funnel: { step: string; sessions: number }[];
  searches: {
    total: number;
    top: { query: string; count: number; zero: number; avgResults: number }[];
    zero: { query: string; count: number; zero: number; avgResults: number }[];
  };
};

const STEPS: Record<string, string> = {
  product_view: "Viewed a product",
  add_to_cart: "Added to cart",
  checkout_start: "Started checkout",
  order_placed: "Placed an order",
};

export default function ProductsSection({ query, reload }: { query: string; reload: number }) {
  const result = useAnalytics<Products>("products", query, reload);
  return (
    <Gate result={result}>
      {(d) => {
        const first = d.funnel[0]?.sessions ?? 0;
        const maxViews = Math.max(1, ...d.products.map((p) => p.views));
        return (
          <div className="space-y-4">
            <Truncated show={d.truncated} />
            <Panel title="Shopping funnel" note="Sessions that reached each step.">
              <BarList
                items={d.funnel.map((f) => ({
                  label: STEPS[f.step] ?? f.step,
                  value: f.sessions,
                  sub: first > 0 ? fmt.pct(f.sessions / first) : undefined,
                }))}
              />
            </Panel>

            <Panel title="Products">
              <DataTable
                rows={d.products}
                rowKey={(r) => r.slug}
                empty="No product views in this range"
                columns={[
                  {
                    label: "Product",
                    render: (r) => (
                      <span className="block min-w-[160px]">
                        <span className="block max-w-[280px] truncate text-white" title={r.slug}>
                          {r.name || r.slug}
                        </span>
                        <Meter value={r.views} max={maxViews} />
                      </span>
                    ),
                  },
                  { label: "Views", align: "right", render: (r) => fmt.n(r.views) },
                  { label: "Avg time", align: "right", render: (r) => fmt.seconds(r.avgSeconds) },
                  { label: "Add to cart", align: "right", render: (r) => fmt.n(r.addToCart) },
                  { label: "Cart rate", align: "right", render: (r) => fmt.pct(r.cartRate) },
                  { label: "Ordered", align: "right", render: (r) => fmt.n(r.orderedQty) },
                ]}
              />
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Top searches" note={`${fmt.n(d.searches.total)} searches in this range.`}>
                <DataTable
                  rows={d.searches.top}
                  rowKey={(r) => r.query}
                  empty="No searches in this range"
                  columns={[
                    { label: "Search", render: (r) => <span className="text-white">{r.query}</span> },
                    { label: "Times", align: "right", render: (r) => fmt.n(r.count) },
                    { label: "Avg results", align: "right", render: (r) => r.avgResults.toFixed(1) },
                  ]}
                />
              </Panel>
              <Panel title="Searches with no results" note="Things people looked for and didn't find.">
                <DataTable
                  rows={d.searches.zero}
                  rowKey={(r) => r.query}
                  empty="Every search found something"
                  columns={[
                    { label: "Search", render: (r) => <span className="text-white">{r.query}</span> },
                    { label: "No results", align: "right", render: (r) => fmt.n(r.zero) },
                  ]}
                />
              </Panel>
            </div>
          </div>
        );
      }}
    </Gate>
  );
}
