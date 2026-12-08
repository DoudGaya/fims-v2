import { type DatasetReport, type ReportingResponse, csvCell,REPORT_FREQUENCIES } from "./catalog";
import { rate, rateLabel, rateNumberFormat } from "./rates";

export type ExportValue = string | number | boolean | null;
export type ExportColumn = {
  key: string;
  label: string;
  kind?: "text" | "number" | "date" | "boolean" | "percent";
};
export type ExportTable = {
  title: string;
  columns: ExportColumn[];
  rows: Record<string, ExportValue>[];
  notes?: string[];
  numberFormats?: Record<string, string[]>;
};
export type ExportDocument = {
  title: string;
  generatedAt: string;
  scope: string[];
  tables: ExportTable[];
};
export function summaryDocument(
  data: ReportingResponse,
  reports: DatasetReport[] = [],
): ExportDocument {
  const selected = reports.length ? reports : data.report ? [data.report] : [];
  const summaries = selected.length ? selected : data.summaries;
  const tables: ExportTable[] = [
    {
      title: "Record totals",
      columns: [
        { key: "dataset", label: "Dataset" },
        { key: "total", label: "All records through end date", kind: "number" },
        { key: "period", label: "Created in period", kind: "number" },
        { key: "previous", label: "Previous period", kind: "number" },
        { key: "latest", label: "Latest record" },
        { key: "availability", label: "Availability" },
      ],
      rows: summaries.map((row) => ({
        dataset: row.label,
        total: row.total,
        period: row.period,
        previous: row.previous,
        latest: row.latest,
        availability: row.error || "Available",
      })),
    },
  ];
  for (const report of selected) {
    tables.push({
      title: `${report.label} - activity`,
      columns: [
        { key: "date", label: "Period beginning (WAT)" },
        { key: "count", label: "Records", kind: "number" },
      ],
      rows: report.trend.map((point) => ({
        date: point.date,
        count: point.value,
      })),
      notes: [
        report.timeBasis,
        report.geographyBasis || "Not geographically attributed",
        "Status breakdowns use current values of records created in the selected period.",
      ],
    });
    for (const [label, points] of [
      [report.breakdownLabel, report.breakdown],
      [report.secondaryLabel, report.secondary],
      ["Recorded state", report.geography],
    ] as const) {
      if (
        !points.length &&
        label === "Recorded state" &&
        !report.geographyBasis
      )
        continue;
      tables.push({
        title: `${report.label} - ${label}`,
        columns: [
          { key: "category", label },
          { key: "count", label: "Records", kind: "number" },
          { key: "share", label: "Share of period", kind: "percent" },
        ],
        rows: points.map((point) => ({
          category: point.name,
          count: point.value,
          share: rate(point.value, report.period ?? 0),
        })),
        numberFormats: {
          share: points.map((point) =>
            rateNumberFormat(point.value, report.period ?? 0),
          ),
        },
      });
    }
    tables.push({
      title: `${report.label} - data quality`,
      columns: [
        { key: "check", label: "Quality check" },
        { key: "affected", label: "Affected records", kind: "number" },
        { key: "denominator", label: "Records in period", kind: "number" },
        { key: "percentage", label: "Percentage affected", kind: "percent" },
      ],
      rows: report.checks.map((check) => ({
        check: check.label,
        affected: check.affected,
        denominator: check.total,
        percentage: rate(check.affected, check.total),
      })),
      numberFormats: {
        percentage: report.checks.map((check) =>
          rateNumberFormat(check.affected, check.total),
        ),
      },
      notes: [
        "Checks can overlap. Percentages use the same period population as the displayed report. No overall integrity score is inferred.",
      ],
    });
    if (report.metrics.length)
      tables.push({
        title: `${report.label} - measures`,
        columns: [
          { key: "metric", label: "Metric" },
          { key: "value", label: "Value", kind: "number" },
          { key: "unit", label: "Unit" },
        ],
        rows: report.metrics.map((metric) => ({
          metric: metric.label,
          value: metric.value,
          unit: metric.unit || "records",
        })),
      });
  }
  return {
    title: "Operational report",
    generatedAt: data.generatedAt,
    scope: [
      data.filters.preset === "custom"
        ? `Period: ${data.filters.start} to ${data.filters.end} (Africa/Lagos)`
        : `Period: ${data.filters.preset === "all" ? "All recorded history" : data.filters.preset === "12m" ? "Last 365 days" : data.filters.preset === "90d" ? "Last 90 days" : "Last 30 days"}`,
      `State: ${data.filters.state || "All states"}`,
      `Frequency: ${REPORT_FREQUENCIES.find(f=>f.id===data.filters.bucket)?.label||data.filters.bucket}`,
      data.scoped
        ? "Scope: your attributed records"
        : "Scope: permitted datasets",
    ],
    tables,
  };
}
export function exportDisplay(
  value: ExportValue,
  column: ExportColumn,
  format?: string,
) {
  if (value === null)
    return column.kind === "percent" ? "Not applicable" : "Not recorded";
  if (column.kind === "percent") {
    const number = Number(value);
    return format?.startsWith('"<')
      ? "<0.0001%"
      : `${(number * 100).toFixed(format?.includes("0000") ? 4 : 2)}%`;
  }
  if (column.kind === "boolean") return value ? "Yes" : "No";
  if (column.kind === "date" && value) {
    const date = new Date(String(value));
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Lagos",
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date)
      : "Not recorded";
  }
  return String(value);
}
export function documentCsv(document: ExportDocument, recordsOnly = false) {
  const rows: unknown[][] = recordsOnly
    ? []
    : [
        ["CCSA FIMS", document.title],
        ["Generated", document.generatedAt],
        ...document.scope.map((value) => [value]),
      ];
  for (const table of document.tables) {
    if (!recordsOnly)
      rows.push(
        [],
        [table.title],
        ...(table.notes || []).map((note) => [note]),
      );
    rows.push(table.columns.map((column) => column.label));
    table.rows.forEach((row, index) =>
      rows.push(
        table.columns.map((column) => {
          const value = row[column.key];
          if (value === null)
            return column.kind === "percent" ? "Not applicable" : "";
          return column.kind === "percent" ||
            column.kind === "date" ||
            column.kind === "boolean"
            ? exportDisplay(
                value,
                column,
                table.numberFormats?.[column.key]?.[index],
              )
            : value;
        }),
      ),
    );
  }
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
export { rateLabel };
