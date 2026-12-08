import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { allowedDatasets,DEFAULT_REPORT_FILTERS,AGENT_ROLES,type ReportFilters,type DatasetId } from '@/lib/reporting/catalog';
import { mayExportRecords } from '@/lib/reporting/export-access';
import { getDatasetReport,supportsGeography } from '@/lib/reporting/service';
import { resolvePeriod,reportInstant,ReportInputError } from '@/lib/reporting/periods';
import { summaryDocument } from '@/lib/reporting/export-model';
import { renderExport,type ExportFormat } from '@/lib/reporting/formats';
import { recordAudit } from '@/lib/audit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const dynamic='force-dynamic';export const maxDuration=90;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function GET(req:NextRequest){
 try{const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});const user=session.user as {id:string;role:string;email?:string},permissions=await getUserPermissions(user.id),params=req.nextUrl.searchParams;
 if(!permissions.some(p=>p===PERMISSIONS.ANALYTICS_READ||p===PERMISSIONS.DASHBOARD_ACCESS))return NextResponse.json({error:'Reporting access required.'},{status:403});
 const datasets=(params.get('datasets')||'').split(',').filter(Boolean) as DatasetId[],allowed=allowedDatasets(permissions,user.role).map(d=>d.id);
 if(!datasets.length||datasets.length>16||new Set(datasets).size!==datasets.length||datasets.some(id=>!allowed.includes(id)))throw new ReportInputError('Choose accessible report datasets.');
 if(datasets.some(id=>!mayExportRecords(user,permissions,id)))return NextResponse.json({error:'Export permission is required for every selected dataset.'},{status:403});
 const format=(params.get('format')||'xlsx') as ExportFormat;if(!['csv','xlsx','pdf'].includes(format))throw new ReportInputError('Choose Excel, CSV or PDF.');
 const filters:ReportFilters={...DEFAULT_REPORT_FILTERS,preset:(params.get('preset')||'12m') as ReportFilters['preset'],start:params.get('start')||'',end:params.get('end')||'',state:(params.get('state')||'').trim(),bucket:(params.get('bucket')||'month') as ReportFilters['bucket']};const now=reportInstant(params.get('asOf'));resolvePeriod(filters,now);
 if(filters.state&&(filters.state.length>100||datasets.some(id=>!supportsGeography(id))))throw new ReportInputError('Clear the state filter for datasets without geography.');
 const reports=[];for(const id of datasets)reports.push(await getDatasetReport(id,filters,user,now));
 const document=summaryDocument({generatedAt:now.toISOString(),filters,datasets,scoped:AGENT_ROLES.includes(user.role),summaries:reports,report:reports[0],states:[]},reports);
 const result=await renderExport(document,format,await readFile(path.join(process.cwd(),'public/ccsa-logo.png')),true);
 await recordAudit(user.id,'EXPORT','reporting',{format,datasets,asOf:document.generatedAt,frequency:filters.bucket});
 return new NextResponse(new Uint8Array(result.bytes),{headers:{...headers,'Content-Type':result.type,'Content-Disposition':`attachment; filename="ccsa-fims-operational-report.${format}"`}});
 }catch(error){return NextResponse.json({error:error instanceof ReportInputError?error.message:'Could not export the report. Retry or narrow its scope.'},{status:error instanceof ReportInputError?400:503,headers});}
}
