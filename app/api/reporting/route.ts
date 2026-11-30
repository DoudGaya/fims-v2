import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getUserPermissions } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/permissionConstants";
import {
  allowedDatasets,
  AGENT_ROLES,
  DEFAULT_REPORT_FILTERS,
  type ReportFilters,
  type ReportingResponse,
  type DatasetSummary,
} from "@/lib/reporting/catalog";
import {
  getDatasetReport,
  getSummaries,
  supportsGeography,
} from "@/lib/reporting/service";
import {
  ReportInputError,
  resolvePeriod,
  reportInstant,
} from "@/lib/reporting/periods";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user)
      return NextResponse.json(
        { error: "Sign in to access reporting." },
        { status: 401, headers },
      );
    const user = session.user as { id: string; role?: string };
    const permissions = await getUserPermissions(user.id);
    if (
      !permissions.some(
        (p) =>
          p === PERMISSIONS.ANALYTICS_READ ||
          p === PERMISSIONS.DASHBOARD_ACCESS,
      )
    )
      return NextResponse.json(
        { error: "Reporting access is not assigned to this account." },
        { status: 403, headers },
      );
    const params = request.nextUrl.searchParams;
    const filters: ReportFilters = {
      ...DEFAULT_REPORT_FILTERS,
      preset: (params.get("preset") ?? "12m") as ReportFilters["preset"],
      start: params.get("start") ?? "",
      end: params.get("end") ?? "",
      state: (params.get("state") ?? "").trim(),
      bucket: (params.get("bucket") ?? "month") as ReportFilters["bucket"],
    };
    if (filters.state.length > 100)
      throw new ReportInputError("State filter is too long.");
    const now = reportInstant(params.get("asOf"));
    resolvePeriod(filters, now);
    const datasets = allowedDatasets(permissions, user.role);
    const selected = params.get("dataset") ?? "overview";
    if (selected !== "overview" && !datasets.some((d) => d.id === selected))
      return NextResponse.json(
        { error: "This dataset is not available to your account." },
        { status: 403, headers },
      );
    if (
      selected !== "overview" &&
      filters.state &&
      !supportsGeography(selected as (typeof datasets)[number]["id"])
    )
      throw new ReportInputError(
        "This record type has no single state. Clear the state filter to view its report.",
      );
    const reportingUser = { id: user.id, role: user.role ?? "" };
    const summaryOnly = params.get("summary") === "true";
    let summaries: DatasetSummary[] = [];
    // Bound DB concurrency; no raw people, contact details or credentials leave this endpoint.
    const summaryDatasets =
      selected === "overview"
        ? datasets
        : datasets.filter((d) => d.id === selected);
    summaries = await getSummaries(
      summaryDatasets.map((d) => d.id),
      filters,
      reportingUser,
      now,
    );
    if (summaryDatasets.length && summaries.every((s) => s.total === null))
      return NextResponse.json(
        { error: "Reporting data is temporarily unavailable. Please retry." },
        { status: 503, headers },
      );
    const target =
      selected === "overview"
        ? (datasets.find((d) => d.id === "farmers") ?? datasets[0])
        : datasets.find((d) => d.id === selected);
    const report =
      !summaryOnly && target
        ? await getDatasetReport(target.id, filters, reportingUser, now)
        : null;
    // The active report and its headline summary must use the same SQL snapshot.
    if (report)
      summaries = summaries.map((summary) =>
        summary.id === report.id
          ? {
              id: report.id,
              label: report.label,
              total: report.total,
              period: report.period,
              previous: report.previous,
              latest: report.latest,
            }
          : summary,
      );
    const response: ReportingResponse = {
      generatedAt: now.toISOString(),
      summaries,
      report,
      datasets: datasets.map((d) => d.id),
      scoped: AGENT_ROLES.includes(reportingUser.role.toLowerCase()),
      filters,
      states: report?.states ?? [],
    };
    return NextResponse.json(response, { headers });
  } catch (error) {
    if (error instanceof ReportInputError)
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers },
      );
    console.error(
      "Reporting query failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json(
      {
        error: "This report could not be loaded. Try a shorter range or retry.",
      },
      { status: 503, headers },
    );
  }
}
