import { mayExportRecords } from '@/lib/reporting/export-access';
import { recordAudit } from '@/lib/audit';
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { authOptions } from "@/lib/authOptions";
import { getUserPermissions } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/permissionConstants";
import { selectedFields } from "@/lib/reporting/record-fields";
import { agentRegistryDocument } from "@/lib/reporting/record-service";
import { renderExport, type ExportFormat } from "@/lib/reporting/formats";
import { ReportInputError, reportInstant } from "@/lib/reporting/periods";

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
        { error: "Sign in to export agents." },
        { status: 401, headers },
      );
    const permissions = await getUserPermissions(
      (session.user as { id: string }).id,
    );
    if (!permissions.includes(PERMISSIONS.AGENTS_READ))
      return NextResponse.json(
        { error: "Agent read access is required." },
        { status: 403, headers },
      );
    const user=session.user as {id:string;email?:string};
    if(!mayExportRecords(user,permissions,'agents'))return NextResponse.json({error:'Agent export permission is required.'},{status:403,headers});
    const params = request.nextUrl.searchParams,
      format = (params.get("format") || "csv") as ExportFormat;
    if (!["csv", "xlsx", "pdf"].includes(format))
      throw new ReportInputError("Choose CSV, Excel or PDF.");
    let columns;
    try {
      columns = selectedFields("agents", params.get("columns"));
    } catch {
      throw new ReportInputError("Choose valid agent report fields.");
    }
    const document = await agentRegistryDocument(
      params,
      columns,
      reportInstant(params.get("asOf")),
      format === "pdf" ? 5000 : 100000,
    );
    const logo = await readFile(
      path.join(process.cwd(), "public", "ccsa-logo.png"),
    );
    const result = await renderExport(document, format, logo, true);
    await recordAudit((session.user as {id:string}).id,'EXPORT','reporting',{dataset:'agents',format,rows:document.tables.reduce((n,t)=>n+t.rows.length,0),fields:columns.map(c=>c.key),asOf:document.generatedAt});
    return new NextResponse(new Uint8Array(result.bytes), {
      headers: {
        ...headers,
        "Content-Type": result.type,
        "Content-Disposition": `attachment; filename="ccsa-fims-agent-performance-${document.generatedAt.slice(0, 10)}.${format}"`,
      },
    });
  } catch (error) {
    if (error instanceof ReportInputError)
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers },
      );
    console.error(
      "Agent export failed",
      error instanceof Error ? error.name : "Unknown",
    );
    return NextResponse.json(
      { error: "Could not export agents. Retry or narrow the filters." },
      { status: 503, headers },
    );
  }
}
