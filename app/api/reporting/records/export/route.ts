import { mayExportRecords } from '@/lib/reporting/export-access';
import { recordAudit } from '@/lib/audit';
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getUserPermissions } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/permissionConstants";
import {
  allowedDatasets,
  DEFAULT_REPORT_FILTERS,
  type ReportFilters,
  type DatasetId,
} from "@/lib/reporting/catalog";
import { selectedFields } from "@/lib/reporting/record-fields";
import { recordDocument } from "@/lib/reporting/record-service";
import { supportsGeography } from "@/lib/reporting/service";
import { renderExport, type ExportFormat } from "@/lib/reporting/formats";
import {
  ReportInputError,
  resolvePeriod,
  reportInstant,
} from "@/lib/reporting/periods";
import { readFile } from "node:fs/promises";
import path from "node:path";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user)
      return NextResponse.json(
        { error: "Sign in to export records." },
        { status: 401, headers },
      );
    const user = session.user as { id: string; role?: string },
      permissions = await getUserPermissions(user.id);
    if (
      !permissions.some(
        (permission) =>
          permission === PERMISSIONS.ANALYTICS_READ ||
          permission === PERMISSIONS.DASHBOARD_ACCESS,
      )
    )
      return NextResponse.json(
        { error: "Reporting access is required." },
        { status: 403, headers },
      );
    const params = request.nextUrl.searchParams,
      id = params.get("dataset") as DatasetId;
    if (
      !allowedDatasets(permissions, user.role).some(
        (dataset) => dataset.id === id,
      )
    )
      return NextResponse.json(
        { error: "This dataset is not available to your account." },
        { status: 403, headers },
      );
    if(!mayExportRecords(session.user as {id:string;email?:string},permissions,id))return NextResponse.json({error:'Export permission for this dataset is required.'},{status:403,headers});
    const format = (params.get("format") || "xlsx") as ExportFormat;
    if (!["csv", "xlsx", "pdf"].includes(format))
      throw new ReportInputError("Choose CSV, Excel or PDF.");
    let columns;
    try {
      columns = selectedFields(id, params.get("columns"));
    } catch {
      throw new ReportInputError("Choose valid fields for this dataset.");
    }
    if(id==='clusters'&&columns.some(c=>c.key==='householdCount')&&!permissions.includes(PERMISSIONS.HOUSEHOLDS_READ))return NextResponse.json({error:'Household read permission is required for cluster household counts.'},{status:403,headers});
    const filters: ReportFilters = {
      ...DEFAULT_REPORT_FILTERS,
      preset: (params.get("preset") || "12m") as ReportFilters["preset"],
      start: params.get("start") || "",
      end: params.get("end") || "",
      state: (params.get("state") || "").trim(),
      bucket: (params.get("bucket") || "month") as ReportFilters["bucket"],
    };
    if (filters.state.length > 100)
      throw new ReportInputError("State filter is too long.");
    if (filters.state && !supportsGeography(id))
      throw new ReportInputError(
        "This dataset has no single state. Clear the state filter.",
      );
    const now = reportInstant(params.get("asOf"));
    resolvePeriod(filters, now);
    const document = await recordDocument(
      id,
      filters,
      { id: user.id, role: user.role || "" },
      columns,
      now,
      format === "pdf" ? 5000 : 100000,
    );
    const logo = await readFile(
      path.join(process.cwd(), "public", "ccsa-logo.png"),
    );
    const result = await renderExport(document, format, logo, true);
    await recordAudit((session.user as {id:string}).id,'EXPORT','reporting',{dataset:id,format,rows:document.tables.reduce((n,t)=>n+t.rows.length,0),fields:columns.map(c=>c.key),asOf:document.generatedAt});
    return new NextResponse(new Uint8Array(result.bytes), {
      headers: {
        ...headers,
        "Content-Type": result.type,
        "Content-Disposition": `attachment; filename="ccsa-fims-${id}-${now.toISOString().slice(0, 10)}.${format}"`,
      },
    });
  } catch (error) {
    if (error instanceof ReportInputError)
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers },
      );
    console.error(
      "Record export failed",
      error instanceof Error ? error.name : "Unknown",
    );
    return NextResponse.json(
      { error: "Could not export this report. Retry or narrow the filters." },
      { status: 503, headers },
    );
  }
}
