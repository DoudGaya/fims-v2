"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileBarChart2,
  FileText,
  Handshake,
  House,
  Info,
  Loader2,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { usePermissions } from "@/components/PermissionProvider";
import { Button } from "@/components/ui/button";
import {
  REPORT_DATASETS,
  DEFAULT_REPORT_FILTERS,
  changePercent,
  csvCell,
  type DatasetId,
  type DatasetReport,
  type ReportFilters,
  type ReportingResponse,
  type ReportView,
} from "@/lib/reporting/catalog";

const fmt = (value: number) =>
  new Intl.NumberFormat("en-NG", { maximumFractionDigits: 1 }).format(value);
const compact = (value: number) =>
  new Intl.NumberFormat("en-NG", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
const icons: Partial<Record<DatasetId, typeof Users>> = {
  farmers: Users,
  farms: Sprout,
  agents: ClipboardCheck,
  households: House,
  businesses: Handshake,
  clusters: Building2,
};
const labelDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
const periodLabel = (f: ReportFilters) =>
  f.preset === "custom"
    ? `${f.start} – ${f.end}`
    : {
        "30d": "Last 30 days",
        "90d": "Last 90 days",
        "12m": "Last 365 days",
        all: "All recorded history",
      }[f.preset];
type SavedView = { name: string; dataset: ReportView; filters: ReportFilters };

export function ReportSkeleton() {
  return (
    <div className="report-loading" role="status">
      <Loader2 className="animate-spin" size={22} />
      <span>Loading your workspace…</span>
    </div>
  );
}
function EmptyChart() {
  return (
    <div className="report-empty">
      <BarChart3 size={26} />
      <p>No records in this period</p>
      <span>Try another period or clear the filters.</span>
    </div>
  );
}
function Delta({
  current,
  previous,
}: {
  current: number;
  previous: number | null;
}) {
  const change = changePercent(current, previous);
  return (
    <span className="report-delta">
      <Activity size={13} />
      {previous === null
        ? "All recorded history"
        : change === null
          ? current
            ? "No prior-period records"
            : "No change"
          : `${Math.abs(change).toFixed(1)}% ${change > 0 ? "more" : change < 0 ? "fewer" : "change"} vs prior period`}
    </span>
  );
}
function Trend({ report }: { report: DatasetReport }) {
  if (!report.trend.length) return <EmptyChart />;
  return (
    <div
      className="report-chart"
      role="img"
      aria-label={`${report.label}: ${fmt(report.period ?? 0)} records across ${report.trend.length} time intervals. Exact values are in Data table and CSV.`}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={report.trend}
          margin={{ top: 12, right: 8, left: -14, bottom: 4 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            minTickGap={36}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tickFormatter={compact}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: "var(--secondary)" }}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--popover-foreground)",
            }}
            formatter={(value) => [fmt(Number(value)), report.label]}
          />
          <Bar
            dataKey="value"
            fill="var(--chart-1)"
            radius={[3, 3, 0, 0]}
            maxBarSize={36}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
function Ranking({
  points,
  total,
  onSelect,
}: {
  points: { name: string; value: number }[];
  total: number;
  onSelect?: (name: string) => void;
}) {
  if (!points.length) return <EmptyChart />;
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div className="report-ranking">
      {points.slice(0, 8).map((p, i) => (
        <div className="report-ranking-row" key={p.name}>
          <div className="report-ranking-label">
            {onSelect && p.name !== "Not recorded" ? (
              <button type="button" onClick={() => onSelect(p.name)}>
                {p.name}
                <ChevronRight size={13} />
              </button>
            ) : (
              <span>{p.name}</span>
            )}
            <strong>
              {fmt(p.value)}
              <small>
                {total ? `${((p.value / total) * 100).toFixed(1)}%` : "—"}
              </small>
            </strong>
          </div>
          <div className="report-track">
            <div
              style={{
                width: `${(p.value / max) * 100}%`,
                opacity: 1 - i * 0.065,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
function Checks({ report }: { report: DatasetReport }) {
  if (!report.checks.length)
    return (
      <div className="report-note">
        <Info size={16} />
        <p>No completeness checks are defined for this record type.</p>
      </div>
    );
  return (
    <div className="report-checks">
      {report.checks.map((c) => (
        <div className="report-check" key={c.label}>
          <div>
            <span>{c.label}</span>
            <small>
              {fmt(c.affected)} of {fmt(c.total)} records
            </small>
          </div>
          <strong className={c.affected ? "report-amber" : "report-teal"}>
            {c.total ? `${((c.affected / c.total) * 100).toFixed(1)}%` : "—"}
          </strong>
        </div>
      ))}
    </div>
  );
}
function exportCsv(data: ReportingResponse, reports: DatasetReport[] = []) {
  const rows: unknown[][] = [
    ["CCSA FIMS aggregate report"],
    ["Generated", data.generatedAt],
    ["Period", periodLabel(data.filters)],
    ["State", data.filters.state || "All states"],
    ["Scope", data.scoped ? "Your assigned records" : "Permitted datasets"],
    [],
    [
      "Dataset",
      "All records through end date",
      "Created in period",
      "Previous equal-duration period",
      "Latest record timestamp",
      "Availability",
    ],
  ];
  data.summaries.forEach((s) =>
    rows.push([
      s.label,
      s.total,
      s.period,
      s.previous,
      s.latest,
      s.error ?? "Available",
    ]),
  );
  for (const r of reports.length ? reports : data.report ? [data.report] : []) {
    rows.push(
      [],
      ["Dataset", r.label],
      ["Time basis", r.timeBasis],
      ["Geography", r.geographyBasis ?? "Not geographically attributed"],
      ["Status breakdowns use current values, not historical transitions."],
      [],
      ["Period beginning (WAT)", "Records"],
    );
    r.trend.forEach((p) => rows.push([p.date, p.value]));
    for (const [label, points] of [
      [r.breakdownLabel, r.breakdown],
      [r.secondaryLabel, r.secondary],
      ["Recorded state", r.geography],
    ] as const) {
      rows.push([], [label, "Records"]);
      points.forEach((p) => rows.push([p.name, p.value]));
    }
    rows.push([], ["Quality check", "Affected records", "Records in period"]);
    r.checks.forEach((c) => rows.push([c.label, c.affected, c.total]));
    rows.push([], ["Metric", "Value", "Unit"]);
    r.metrics.forEach((m) =>
      rows.push([m.label, m.value, m.unit ?? "records"]),
    );
  }
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8;" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `fims-report-${data.generatedAt.slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReportingWorkspace({
  mode = "analytics",
}: {
  mode?: "dashboard" | "analytics" | "reports";
}) {
  const router = useRouter(),
    params = useSearchParams(),
    { data: session, status } = useSession();
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const initial = params.get("dataset");
  const [dataset, setDataset] = useState<ReportView>(
    initial && REPORT_DATASETS.some((d) => d.id === initial)
      ? (initial as DatasetId)
      : "overview",
  );
  const [filters, setFilters] = useState<ReportFilters>({
    ...DEFAULT_REPORT_FILTERS,
    preset: (params.get("preset") ?? "12m") as ReportFilters["preset"],
    start: params.get("start") ?? "",
    end: params.get("end") ?? "",
    state: params.get("state") ?? "",
    bucket: (params.get("bucket") ?? "month") as ReportFilters["bucket"],
  });
  const [draft, setDraft] = useState(filters),
    [data, setData] = useState<ReportingResponse | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<"insights" | "data" | "quality">("insights"),
    [saved, setSaved] = useState<SavedView[]>([]),
    [viewName, setViewName] = useState(""),
    [showSave, setShowSave] = useState(false);
  const [reportIds, setReportIds] = useState<DatasetId[]>([
      "farmers",
      "farms",
      "agents",
      "households",
      "businesses",
      "clusters",
    ]),
    [builtReports, setBuiltReports] = useState<DatasetReport[]>([]),
    [building, setBuilding] = useState(false),
    [reportError, setReportError] = useState("");
  const [stateOptions, setStateOptions] = useState<string[]>([]);
  const requestVersion = useRef(0);
  const sessionId = (session?.user as { id?: string } | undefined)?.id;
  const storageKey = `fims-report-views-v1:${sessionId ?? ""}`;
  const urlQuery = params.toString();
  useEffect(() => {
    const query = new URLSearchParams(urlQuery);
    const candidate = query.get("dataset");
    const nextDataset: ReportView = REPORT_DATASETS.some(
      (d) => d.id === candidate,
    )
      ? (candidate as DatasetId)
      : "overview";
    const nextFilters: ReportFilters = {
      preset: (query.get("preset") ?? "12m") as ReportFilters["preset"],
      start: query.get("start") ?? "",
      end: query.get("end") ?? "",
      state: query.get("state") ?? "",
      bucket: (query.get("bucket") ?? "month") as ReportFilters["bucket"],
    };
    // Browser back/forward and shared URLs are an external source of view state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDataset((current) => (current === nextDataset ? current : nextDataset));
    setFilters((current) =>
      JSON.stringify(current) === JSON.stringify(nextFilters)
        ? current
        : nextFilters,
    );
    setDraft((current) =>
      JSON.stringify(current) === JSON.stringify(nextFilters)
        ? current
        : nextFilters,
    );
  }, [urlQuery]);
  useEffect(() => {
    if (!sessionId) return;
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(value))
        // Browser-only saved preferences are loaded after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSaved(
          value
            .filter((v) => typeof v.name === "string" && v.filters && v.dataset)
            .slice(0, 12),
        );
    } catch {}
  }, [sessionId, storageKey]);
  const fetchQuery = useCallback(
    (target: ReportView) =>
      new URLSearchParams({ dataset: target, ...filters }).toString(),
    [filters],
  );
  useEffect(() => {
    if (status === "loading" || permissionsLoading) return;
    if (status !== "authenticated") {
      router.replace("/auth/signin");
      return;
    }
    const controller = new AbortController(),
      version = ++requestVersion.current;
    // Synchronise the visible request state with this external fetch lifecycle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    setBuiltReports([]);
    setReportError("");
    fetch(`/api/reporting?${fetchQuery(dataset)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw Error(body.error ?? "Could not load this report.");
        return body as ReportingResponse;
      })
      .then((result) => {
        if (version !== requestVersion.current) return;
        setData(result);
        if (result.states.length && !filters.state)
          setStateOptions(result.states);
      })
      .catch((e) => {
        if (e.name !== "AbortError" && version === requestVersion.current) {
          setError(e.message);
          setData(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    dataset,
    fetchQuery,
    revision,
    status,
    permissionsLoading,
    router,
    filters.state,
  ]);
  const chooseDataset = (id: ReportView) => {
    setDataset(id);
    setTab("insights");
    if (mode === "dashboard" && id !== "overview")
      router.push(`/analytics?${fetchQuery(id)}`);
    else
      router.replace(
        `${mode === "reports" ? "/reports" : mode === "dashboard" ? "/dashboard" : "/analytics"}?${fetchQuery(id)}`,
        { scroll: false },
      );
  };
  const applyFilters = (next: ReportFilters) => {
    setFilters(next);
    setDraft(next);
    router.replace(
      `${mode === "dashboard" ? "/dashboard" : mode === "reports" ? "/reports" : "/analytics"}?${new URLSearchParams({ dataset, ...next })}`,
      { scroll: false },
    );
  };
  const permitted = data
    ? REPORT_DATASETS.filter((d) => data.datasets.includes(d.id))
    : REPORT_DATASETS.filter((d) => hasPermission(d.permission));
  const report = data?.report,
    displayDataset = REPORT_DATASETS.find((d) => d.id === dataset),
    pending = JSON.stringify(draft) !== JSON.stringify(filters);
  const saveView = () => {
    const name = viewName.trim();
    if (!name) return;
    const views = [
      { name, dataset, filters },
      ...saved.filter((v) => v.name !== name),
    ].slice(0, 12);
    try {
      localStorage.setItem(storageKey, JSON.stringify(views));
      setSaved(views);
      setViewName("");
      setShowSave(false);
    } catch {
      setError("This browser could not save the view.");
    }
  };
  const buildReport = async () => {
    if (!data || building) return;
    const version = requestVersion.current;
    setBuilding(true);
    setReportError("");
    const reports: DatasetReport[] = [],
      failures: string[] = [];
    const chosen = reportIds.filter((id) => data.datasets.includes(id));
    for (let i = 0; i < chosen.length; i += 2) {
      const batch = await Promise.allSettled(
        chosen.slice(i, i + 2).map(async (id) => {
          const r = await fetch(`/api/reporting?${fetchQuery(id)}`, {
              cache: "no-store",
            }),
            body = await r.json();
          if (!r.ok || !body.report) throw Error(id);
          return body.report as DatasetReport;
        }),
      );
      batch.forEach((r, j) =>
        r.status === "fulfilled"
          ? reports.push(r.value)
          : failures.push(
              REPORT_DATASETS.find((d) => d.id === chosen[i + j])!.label,
            ),
      );
    }
    if (version === requestVersion.current) {
      setBuiltReports(reports);
      if (failures.length)
        setReportError(
          `Unavailable sections: ${failures.join(", ")}. These are excluded.`,
        );
    }
    setBuilding(false);
  };
  return (
    <div
      aria-busy={loading}
      className={`report-workspace ${mode === "reports" ? "report-builder-page" : ""}`}
    >
      <div className="report-page-heading">
        <div>
          <div className="report-eyebrow">
            {mode === "dashboard"
              ? "YOUR WORKSPACE"
              : mode === "reports"
                ? "REPORTING"
                : "EXPLORE YOUR DATA"}
          </div>
          <h1>
            {mode === "dashboard"
              ? "Operations overview"
              : mode === "reports"
                ? "Report builder"
                : "Analytics & insights"}
          </h1>
          <p>
            {mode === "dashboard"
              ? "Your records, field activity and programme coverage."
              : mode === "reports"
                ? "Bring the records that matter together in one report."
                : "Understand what is changing. Find the records behind the numbers."}
          </p>
        </div>
        <div className="report-heading-actions">
          {mode === "dashboard" ? (
            <Button asChild>
              <Link href="/analytics">
                <BarChart3 />
                Explore analytics
              </Link>
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={
                  !data ||
                  loading ||
                  building ||
                  (mode === "reports" && !builtReports.length)
                }
                onClick={() => exportCsv(data!, builtReports)}
              >
                <Download />
                Export CSV
              </Button>
              <Button
                variant="outline"
                disabled={
                  !data ||
                  loading ||
                  building ||
                  (mode === "reports" && !builtReports.length)
                }
                onClick={() => window.print()}
              >
                <Printer />
                Print / PDF
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="report-filters no-print">
        <div className="report-filter-label">
          <SlidersHorizontal size={16} />
          <span>Reporting scope</span>
        </div>
        <label>
          Period
          <select
            value={draft.preset}
            onChange={(e) =>
              setDraft({
                ...draft,
                preset: e.target.value as ReportFilters["preset"],
              })
            }
          >
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="12m">Last 365 days</option>
            <option value="all">All recorded history</option>
            <option value="custom">Custom dates</option>
          </select>
        </label>
        {draft.preset === "custom" && (
          <>
            <label>
              From
              <input
                type="date"
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                value={draft.end}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              />
            </label>
          </>
        )}
        <label>
          State
          <select
            value={draft.state}
            onChange={(e) => setDraft({ ...draft, state: e.target.value })}
          >
            <option value="">All states</option>
            {[
              ...new Set([
                ...stateOptions,
                ...(draft.state ? [draft.state] : []),
              ]),
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Interval
          <select
            value={draft.bucket}
            onChange={(e) =>
              setDraft({
                ...draft,
                bucket: e.target.value as ReportFilters["bucket"],
              })
            }
          >
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
        </label>
        <Button
          size="sm"
          variant={pending ? "default" : "outline"}
          onClick={() => applyFilters(draft)}
          disabled={loading || building}
        >
          <Check size={14} />
          Apply
        </Button>
        {(filters.state ||
          filters.preset !== "12m" ||
          filters.bucket !== "month") && (
          <button
            className="report-text-button"
            onClick={() => applyFilters(DEFAULT_REPORT_FILTERS)}
          >
            Reset
          </button>
        )}
        <div className="report-filter-end">
          <button
            className="report-icon-button"
            aria-label="Refresh data"
            disabled={loading || building}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
          {mode !== "dashboard" && (
            <button
              className="report-icon-button"
              aria-label="Save this view"
              onClick={() => setShowSave((v) => !v)}
            >
              <Save size={16} />
            </button>
          )}
        </div>
      </div>
      {showSave && (
        <div className="report-save no-print">
          <label className="sr-only" htmlFor="report-view-name">
            View name
          </label>
          <input
            id="report-view-name"
            placeholder="Name this view"
            maxLength={64}
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
          <Button size="sm" disabled={!viewName.trim()} onClick={saveView}>
            Save view
          </Button>
          <small>Saved on this browser for your account.</small>
        </div>
      )}
      {!!saved.length && mode !== "dashboard" && (
        <div className="report-saved-views no-print">
          <span>Saved views</span>
          {saved.map((v) => (
            <span className="report-saved" key={v.name}>
              <button
                onClick={() => {
                  setDataset(v.dataset);
                  setFilters(v.filters);
                  setDraft(v.filters);
                  router.replace(
                    `${mode === "reports" ? "/reports" : "/analytics"}?${new URLSearchParams({ dataset: v.dataset, ...v.filters })}`,
                    { scroll: false },
                  );
                }}
              >
                {v.name}
              </button>
              <button
                aria-label={`Delete saved view ${v.name}`}
                onClick={() => {
                  const next = saved.filter((x) => x.name !== v.name);
                  setSaved(next);
                  try {
                    localStorage.setItem(storageKey, JSON.stringify(next));
                  } catch {}
                }}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="report-scope-line">
        <span>
          <span className="report-status-dot" />
          {periodLabel(filters)} <span>/</span> {filters.state || "All states"}
          {data?.scoped && " / Your assigned records"}
        </span>
        <span>
          {loading
            ? "Updating…"
            : data
              ? `Retrieved ${new Date(data.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })} WAT`
              : ""}
        </span>
      </div>
      {pending && (
        <div className="report-note no-print">
          <Info size={15} />
          <p>Select Apply to update the report with your changed filters.</p>
        </div>
      )}
      {error && (
        <div className="report-error" role="alert">
          <Info size={20} />
          <div>
            <strong>Report unavailable</strong>
            <p>{error}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRevision((v) => v + 1)}
          >
            Retry
          </Button>
        </div>
      )}
      {loading ? (
        <ReportSkeleton />
      ) : (
        data && (
          <>
            {mode !== "dashboard" && (
              <div className="report-dataset-bar no-print">
                <label>
                  <span>Records</span>
                  <select
                    aria-label="Choose dataset"
                    value={dataset}
                    onChange={(e) =>
                      chooseDataset(e.target.value as ReportView)
                    }
                  >
                    <option value="overview">All records</option>
                    {permitted.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>
                {displayDataset && (
                  <Button size="sm" variant="ghost" asChild>
                    <Link href={displayDataset.path}>
                      Open registry
                      <ArrowRight size={14} />
                    </Link>
                  </Button>
                )}
                <Link
                  className="report-text-link"
                  href={mode === "reports" ? "/analytics" : "/reports"}
                >
                  <FileBarChart2 size={15} />
                  {mode === "reports" ? "Back to analytics" : "Build a report"}
                </Link>
              </div>
            )}
            {mode === "reports" ? (
              <>
                <section className="report-panel no-print">
                  <div className="report-panel-heading">
                    <div>
                      <h2>Choose your report sections</h2>
                      <p>
                        Each section uses your selected period and state.
                        Records without state attribution need All states.
                      </p>
                    </div>
                  </div>
                  <div className="report-section-picker">
                    {permitted.map((d) => (
                      <label key={d.id}>
                        <input
                          type="checkbox"
                          checked={reportIds.includes(d.id)}
                          onChange={(e) => {
                            setBuiltReports([]);
                            setReportIds((ids) =>
                              e.target.checked
                                ? [...ids, d.id]
                                : ids.filter((id) => id !== d.id),
                            );
                          }}
                        />
                        {d.label}
                      </label>
                    ))}
                  </div>
                  <Button
                    disabled={
                      building ||
                      loading ||
                      !reportIds.some((id) => data.datasets.includes(id))
                    }
                    onClick={buildReport}
                  >
                    {building ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <FileBarChart2 />
                    )}
                    {building ? "Preparing report…" : "Generate report"}
                  </Button>
                </section>
                {reportError && (
                  <div className="report-note" role="alert">
                    <Info size={16} />
                    <p>{reportError}</p>
                  </div>
                )}
                {builtReports.length ? (
                  <div className="report-document">
                    <div className="report-document-heading">
                      <span>CCSA FIMS</span>
                      <h2>Programme & operations report</h2>
                      <p>
                        {periodLabel(filters)} · {filters.state || "All states"}{" "}
                        · Generated {labelDate(data.generatedAt)}
                      </p>
                    </div>
                    {builtReports.map((r) => (
                      <section className="report-document-section" key={r.id}>
                        <div className="report-panel-heading">
                          <div>
                            <h2>{r.label}</h2>
                            <p>{r.description}</p>
                          </div>
                          <strong>
                            {fmt(r.period ?? 0)}
                            <small> records in period</small>
                          </strong>
                        </div>
                        <div className="report-mini-metrics">
                          <span>
                            All records through end date
                            <strong>{fmt(r.total ?? 0)}</strong>
                          </span>
                          <span>
                            Prior equal-duration period
                            <strong>
                              {r.previous === null ? "—" : fmt(r.previous)}
                            </strong>
                          </span>
                          {r.metrics.map((m) => (
                            <span key={m.label}>
                              {m.label}
                              <strong>
                                {fmt(m.value)} {m.unit}
                              </strong>
                            </span>
                          ))}
                        </div>
                        <Trend report={r} />
                        <div className="report-two-columns">
                          <div>
                            <h3>{r.breakdownLabel}</h3>
                            <Ranking
                              points={r.breakdown}
                              total={r.period ?? 0}
                            />
                          </div>
                          <div>
                            <h3>Completeness & exceptions</h3>
                            <Checks report={r} />
                          </div>
                        </div>
                        <p className="report-footnote">
                          {r.timeBasis}. {r.geographyBasis} Status reflects
                          current values, not historical transitions.
                        </p>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="report-print-placeholder">
                    <FileText size={28} />
                    <h2>Your report starts here</h2>
                    <p>
                      Select record types, then generate a report to review,
                      export or print.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                {dataset === "overview" ? (
                  <>
                    <div className="report-metric-grid">
                      {data.summaries
                        .filter((s) =>
                          [
                            "farmers",
                            "farms",
                            "agents",
                            "households",
                            "businesses",
                            "clusters",
                          ].includes(s.id),
                        )
                        .map((s) => {
                          const Icon = icons[s.id] ?? Users;
                          return (
                            <button
                              className="report-metric"
                              key={s.id}
                              onClick={() => chooseDataset(s.id)}
                              disabled={loading}
                            >
                              <div className="report-metric-label">
                                <span>{s.label}</span>
                                <Icon size={17} />
                              </div>
                              <div className="report-metric-value">
                                {s.total === null ? "—" : fmt(s.total)}
                                <ArrowUpRight size={16} />
                              </div>
                              <div className="report-metric-description">
                                {s.period === null
                                  ? s.error
                                  : `${fmt(s.period)} added in period`}
                              </div>
                              {s.period !== null && (
                                <Delta
                                  current={s.period}
                                  previous={s.previous}
                                />
                              )}
                            </button>
                          );
                        })}
                    </div>
                    <div className="report-section-title">
                      <div>
                        <h2>Activity & coverage</h2>
                        <p>
                          {report
                            ? `${report.label} · ${report.timeBasis.toLowerCase()}`
                            : "Your permitted records"}
                        </p>
                      </div>
                      <Link href="/analytics">
                        Explore records
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  </>
                ) : (
                  report && (
                    <>
                      <div className="report-entity-heading">
                        <div>
                          <h2>{report.label}</h2>
                          <p>{report.description}</p>
                        </div>
                        <div className="report-entity-count">
                          <strong>{fmt(report.total ?? 0)}</strong>
                          <span>records through end date</span>
                        </div>
                      </div>
                      <div className="report-mini-metrics">
                        <span>
                          Created in period
                          <strong>{fmt(report.period ?? 0)}</strong>
                        </span>
                        <span>
                          Prior equal-duration period
                          <strong>
                            {report.previous === null
                              ? "—"
                              : fmt(report.previous)}
                          </strong>
                        </span>
                        {report.metrics.map((m) => (
                          <span key={m.label}>
                            {m.label}
                            <strong>
                              {fmt(m.value)} {m.unit}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </>
                  )
                )}
                {report && (
                  <>
                    <div
                      className="report-tabs no-print"
                      role="tablist"
                      aria-label="Report view"
                    >
                      {(["insights", "data", "quality"] as const).map((t) => (
                        <button
                          key={t}
                          id={`report-tab-${t}`}
                          role="tab"
                          aria-selected={tab === t}
                          aria-controls="report-tabpanel"
                          onClick={() => setTab(t)}
                        >
                          {t === "insights" ? (
                            <BarChart3 size={15} />
                          ) : t === "data" ? (
                            <FileText size={15} />
                          ) : (
                            <ShieldCheck size={15} />
                          )}{" "}
                          {t === "insights"
                            ? "Insights"
                            : t === "data"
                              ? "Data table"
                              : "Data quality"}
                        </button>
                      ))}
                    </div>
                    <div
                      id="report-tabpanel"
                      role="tabpanel"
                      aria-labelledby={`report-tab-${tab}`}
                    >
                      {tab === "insights" ? (
                        <>
                          <div className="report-main-grid">
                            <section className="report-panel">
                              <div className="report-panel-heading">
                                <div>
                                  <h2>{report.label} activity</h2>
                                  <p>
                                    {fmt(report.period ?? 0)} records in the
                                    selected period
                                  </p>
                                </div>
                                <span className="report-badge">
                                  {filters.bucket === "day"
                                    ? "Daily"
                                    : filters.bucket === "week"
                                      ? "Weekly"
                                      : "Monthly"}
                                </span>
                              </div>
                              <Trend report={report} />
                              <div className="report-panel-footer">
                                <Delta
                                  current={report.period ?? 0}
                                  previous={report.previous}
                                />
                                <span>
                                  First and last intervals may be partial.
                                </span>
                              </div>
                            </section>
                            <section className="report-panel">
                              <div className="report-panel-heading">
                                <div>
                                  <h2>
                                    {report.geographyBasis
                                      ? "Geographic coverage"
                                      : report.breakdownLabel}
                                  </h2>
                                  <p>
                                    {report.geographyBasis
                                      ? "Recorded state · select to filter"
                                      : "Current values for records in period"}
                                  </p>
                                </div>
                                <MapPin size={17} />
                              </div>
                              <Ranking
                                points={
                                  report.geographyBasis
                                    ? report.geography
                                    : report.breakdown
                                }
                                total={report.period ?? 0}
                                onSelect={
                                  report.geographyBasis
                                    ? (state) =>
                                        applyFilters({ ...filters, state })
                                    : undefined
                                }
                              />
                            </section>
                          </div>
                          <div className="report-two-columns">
                            <section className="report-panel">
                              <div className="report-panel-heading">
                                <div>
                                  <h2>{report.breakdownLabel}</h2>
                                  <p>
                                    Current values for records in the period
                                  </p>
                                </div>
                              </div>
                              <Ranking
                                points={report.breakdown}
                                total={report.period ?? 0}
                              />
                            </section>
                            <section className="report-panel">
                              <div className="report-panel-heading">
                                <div>
                                  <h2>{report.secondaryLabel}</h2>
                                  <p>
                                    Composition of the same record population
                                  </p>
                                </div>
                              </div>
                              <Ranking
                                points={report.secondary}
                                total={report.period ?? 0}
                              />
                            </section>
                          </div>
                        </>
                      ) : tab === "quality" ? (
                        <section className="report-panel">
                          <div className="report-panel-heading">
                            <div>
                              <h2>Completeness & operational exceptions</h2>
                              <p>
                                Checks can overlap. Missing optional fields are
                                review cues, not automatically invalid records.
                              </p>
                            </div>
                            <ShieldCheck size={20} />
                          </div>
                          <Checks report={report} />
                        </section>
                      ) : (
                        <div className="report-two-columns">
                          <section className="report-panel">
                            <div className="report-panel-heading">
                              <h2>Activity by interval</h2>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => exportCsv(data)}
                              >
                                <Download size={14} />
                                CSV
                              </Button>
                            </div>
                            <div className="report-data-scroll">
                              <table className="report-table">
                                <thead>
                                  <tr>
                                    <th>Period beginning (WAT)</th>
                                    <th className="numeric">Records</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {report.trend.map((p) => (
                                    <tr key={p.date}>
                                      <td>{p.date}</td>
                                      <td className="numeric">
                                        {fmt(p.value)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              {!report.trend.length && <EmptyChart />}
                            </div>
                          </section>
                          <section className="report-panel">
                            <div className="report-panel-heading">
                              <h2>{report.breakdownLabel}</h2>
                            </div>
                            <table className="report-table">
                              <thead>
                                <tr>
                                  <th>Category</th>
                                  <th className="numeric">Records</th>
                                  <th className="numeric">Share</th>
                                </tr>
                              </thead>
                              <tbody>
                                {report.breakdown.map((p) => (
                                  <tr key={p.name}>
                                    <td>{p.name}</td>
                                    <td className="numeric">{fmt(p.value)}</td>
                                    <td className="numeric">
                                      {report.period
                                        ? `${((p.value / report.period) * 100).toFixed(1)}%`
                                        : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </section>
                        </div>
                      )}
                    </div>
                    <details className="report-methodology">
                      <summary>
                        <Info size={14} />
                        About these numbers
                      </summary>
                      <p>
                        {report.timeBasis}; dates use Africa/Lagos time. Totals
                        include records stored before the selected end date.
                        Period counts apply both date bounds. Comparisons use
                        the immediately preceding interval of equal elapsed
                        duration.{" "}
                        {report.geographyBasis ??
                          "This record type has no single state attribution; use All states."}{" "}
                        Status breakdowns show current values, not historical
                        transitions. Counts can change when records are
                        corrected or deleted. Empty bins mean no matching stored
                        creations. The current interval may be incomplete.
                      </p>
                      <p>
                        Only permitted datasets are included. Agent totals count
                        mobile-role user accounts, including those without an
                        agent profile. Land area includes positive recorded
                        farmSize values in hectares. Registration, farm capture
                        and verification are tracked separately.
                      </p>
                    </details>
                  </>
                )}
                {dataset === "overview" && (
                  <section className="report-panel">
                    <div className="report-panel-heading">
                      <div>
                        <h2>All record types</h2>
                        <p>
                          Explore trends, breakdowns and completeness for each
                          dataset.
                        </p>
                      </div>
                      <FileBarChart2 size={18} />
                    </div>
                    <div className="report-table-wrapper">
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>Records</th>
                            <th className="numeric">All records</th>
                            <th className="numeric">Added in period</th>
                            <th className="numeric">Prior period</th>
                            <th>Latest record</th>
                            <th>
                              <span className="sr-only">Explore</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.summaries.map((s) => (
                            <tr key={s.id}>
                              <td>
                                <button
                                  className="report-table-link"
                                  onClick={() => chooseDataset(s.id)}
                                >
                                  {s.label}
                                </button>
                                {s.error && (
                                  <small className="report-unavailable">
                                    {s.error}
                                  </small>
                                )}
                              </td>
                              <td className="numeric">
                                {s.total === null ? "—" : fmt(s.total)}
                              </td>
                              <td className="numeric">
                                {s.period === null ? "—" : fmt(s.period)}
                              </td>
                              <td className="numeric">
                                {s.previous === null ? "—" : fmt(s.previous)}
                              </td>
                              <td>{s.latest ? labelDate(s.latest) : "—"}</td>
                              <td>
                                <button
                                  aria-label={`Explore ${s.label}`}
                                  className="report-icon-button"
                                  onClick={() => chooseDataset(s.id)}
                                >
                                  <ArrowRight size={16} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
                {mode === "dashboard" && (
                  <div className="report-quick-actions no-print">
                    <span>Quick actions</span>
                    {hasPermission("farmers.create") && (
                      <Link href="/farmers/create">
                        <Plus size={15} />
                        Register farmer
                      </Link>
                    )}
                    {hasPermission("agents.create") && (
                      <Link href="/agents/create">
                        <Plus size={15} />
                        Add agent
                      </Link>
                    )}
                    {hasPermission("households.read") && (
                      <Link href="/households">
                        <House size={15} />
                        Household registry
                      </Link>
                    )}
                    <Link href="/reports">
                      <FileBarChart2 size={15} />
                      Build a report
                    </Link>
                  </div>
                )}
              </>
            )}
          </>
        )
      )}
      <div className="report-footer">
        <span>CCSA · Centre for Climate-Smart Agriculture</span>
        <span>FIMS reporting</span>
      </div>
    </div>
  );
}
