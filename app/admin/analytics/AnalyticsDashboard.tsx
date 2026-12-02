"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { FilterChips, ui } from "../ui";
import { label, useAnalytics } from "./parts";
import OverviewSection from "./OverviewSection";
import SourcesSection from "./SourcesSection";
import BotsSection from "./BotsSection";
import SharesSection from "./SharesSection";
import ProductsSection from "./ProductsSection";
import JourneysSection, { type JourneyFilter } from "./JourneysSection";
import { VIEWS, type View } from "./views";


const VIEW_LABELS: Record<View, string> = {
  overview: "Overview",
  sources: "Sources",
  bots: "AI & bots",
  shares: "Shared links",
  products: "Products",
  journeys: "Journeys",
};

type Preset = "today" | "7d" | "30d" | "90d" | "custom";
type Range = { preset: Preset; from: string; to: string };
type Filters = { source: string; device: string; country: string; platform: string };

const DAY = 24 * 3600 * 1000;

function presetRange(preset: Exclude<Preset, "custom">): Range {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = preset === "today" ? 1 : preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  start.setDate(start.getDate() - (days - 1));
  return { preset, from: start.toISOString(), to: now.toISOString() };
}

/** YYYY-MM-DD in local time → ISO start of that local day. */
function localDay(value: string, addDays = 0) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d + addDays).toISOString();
}

function dateInput(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AnalyticsDashboard({ initialView }: { initialView: View }) {
  const [view, setView] = useState<View>(initialView);
  const [range, setRange] = useState<Range>(() => presetRange("7d"));
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [customError, setCustomError] = useState("");
  const [filters, setFilters] = useState<Filters>({ source: "", device: "", country: "", platform: "" });
  const [journey, setJourney] = useState<JourneyFilter>({ only: "", share: "", page: 1, sessionId: "" });
  const [reload, setReload] = useState(0);

  const tz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Beirut", []);
  const rangeQuery = new URLSearchParams({ from: range.from, to: range.to, tz }).toString();
  const query = useMemo(() => {
    const qs = new URLSearchParams(rangeQuery);
    for (const [k, v] of Object.entries(filters)) if (v) qs.set(k, v);
    return qs.toString();
  }, [rangeQuery, filters]);

  const facets = useAnalytics<{ sources: string[]; devices: string[]; countries: string[]; platforms: string[] }>(
    "facets",
    rangeQuery,
    reload
  );

  function pickView(next: View) {
    setView(next);
    window.history.replaceState(null, "", `/admin/analytics${next === "overview" ? "" : `?view=${next}`}`);
  }

  function pickPreset(preset: Preset) {
    setCustomError("");
    if (preset === "custom") {
      setCustom({ from: dateInput(range.from), to: dateInput(new Date(Date.parse(range.to) - 1).toISOString()) });
      setRange({ ...range, preset: "custom" });
      return;
    }
    setRange(presetRange(preset));
    setJourney((j) => ({ ...j, page: 1 }));
  }

  function applyCustom() {
    if (!custom.from || !custom.to) return setCustomError("Pick both dates.");
    const from = localDay(custom.from);
    const to = localDay(custom.to, 1);
    if (Date.parse(from) >= Date.parse(to)) return setCustomError("The start must be before the end.");
    if (Date.parse(to) - Date.parse(from) > 366 * DAY) return setCustomError("Pick a range of one year or less.");
    setCustomError("");
    setRange({ preset: "custom", from, to });
    setJourney((j) => ({ ...j, page: 1 }));
  }

  function refresh() {
    if (range.preset !== "custom") setRange(presetRange(range.preset));
    setReload((n) => n + 1);
  }

  function setFilter(key: keyof Filters, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
    setJourney((j) => ({ ...j, page: 1 }));
  }

  const f = facets.data;
  const filterSelects: { key: keyof Filters; label: string; options: string[] }[] = [
    { key: "source", label: "All sources", options: f?.sources ?? [] },
    { key: "device", label: "All devices", options: f?.devices ?? [] },
    { key: "country", label: "All countries", options: f?.countries ?? [] },
    { key: "platform", label: "Web and app", options: f?.platforms?.length ? f.platforms : ["web", "app"] },
  ];

  return (
    <div className="space-y-4">
      {/* Section tabs */}
      <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" aria-label="Analytics sections">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => pickView(v)}
            aria-current={v === view ? "page" : undefined}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              v === view ? "bg-white/[0.08] text-white" : "text-white/50 hover:bg-white/[0.03] hover:text-white"
            }`}
          >
            {VIEW_LABELS[v]}
          </button>
        ))}
      </nav>

      {/* Date range and filters */}
      <div className={`${ui.panelPad} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FilterChips<Preset>
            value={range.preset}
            onChange={pickPreset}
            options={[
              { value: "today", label: "Today" },
              { value: "7d", label: "7 days" },
              { value: "30d", label: "30 days" },
              { value: "90d", label: "90 days" },
              { value: "custom", label: "Custom" },
            ]}
          />
          <button type="button" className={ui.btnSm} onClick={refresh}>
            <RefreshCw size={13} aria-hidden="true" /> Refresh
          </button>
        </div>

        {range.preset === "custom" && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-white/50">
              From
              <input
                type="date"
                value={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                className={`${ui.input} mt-1 w-auto [color-scheme:dark]`}
              />
            </label>
            <label className="text-xs text-white/50">
              To
              <input
                type="date"
                value={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                className={`${ui.input} mt-1 w-auto [color-scheme:dark]`}
              />
            </label>
            <button type="button" className={ui.btn} onClick={applyCustom}>
              Apply
            </button>
            {customError && <p className="w-full text-xs text-red-300">{customError}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {filterSelects.map((s) => (
            <select
              key={s.key}
              value={filters[s.key]}
              onChange={(e) => setFilter(s.key, e.target.value)}
              className={`${ui.select} py-2 text-xs`}
              aria-label={s.label}
            >
              <option value="">{s.label}</option>
              {[...new Set([...s.options, ...(filters[s.key] ? [filters[s.key]] : [])])].map((o) => (
                <option key={o} value={o}>
                  {s.key === "country" ? o : label(o)}
                </option>
              ))}
            </select>
          ))}
        </div>
      </div>

      {view === "overview" && <OverviewSection query={query} reload={reload} />}
      {view === "sources" && <SourcesSection query={query} reload={reload} />}
      {view === "bots" && <BotsSection query={query} reload={reload} />}
      {view === "shares" && (
        <SharesSection
          query={query}
          reload={reload}
          onOpenJourneys={(share) => {
            setJourney({ only: "", share, page: 1, sessionId: "" });
            pickView("journeys");
          }}
        />
      )}
      {view === "products" && <ProductsSection query={query} reload={reload} />}
      {view === "journeys" && <JourneysSection query={query} reload={reload} filter={journey} onFilter={setJourney} />}
    </div>
  );
}
