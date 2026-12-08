import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissionConstants';
import { clusterInsights } from '@/lib/reporting/cluster-insights';
import { mayExportRecords } from '@/lib/reporting/export-access';
import { renderExport,type ExportFormat } from '@/lib/reporting/formats';
import { reportInstant,ReportInputError } from '@/lib/reporting/periods';
import { recordAudit } from '@/lib/audit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});const user=session.user as {id:string;email?:string},permissions=await getUserPermissions(user.id);
 if(![PERMISSIONS.CLUSTERS_READ,PERMISSIONS.FARMERS_READ,PERMISSIONS.FARMS_READ,PERMISSIONS.HOUSEHOLDS_READ].every(p=>permissions.includes(p)))return NextResponse.json({error:'Cluster and record read access is required.'},{status:403});
 const format=req.nextUrl.searchParams.get('format');if(format&&!['xlsx','csv','pdf'].includes(format))throw new ReportInputError('Choose Excel, CSV or PDF.');if(format&&!mayExportRecords(user,permissions,'clusters'))return NextResponse.json({error:'Report export permission required.'},{status:403});
 const report=await clusterInsights((await params).id,req.nextUrl.searchParams.get('includeSubclusters')!=='false',reportInstant(req.nextUrl.searchParams.get('asOf')));
 if(!format)return NextResponse.json({...report,canExport:mayExportRecords(user,permissions,'clusters')},{headers});
 const result=await renderExport(report.document,format as ExportFormat,await readFile(path.join(process.cwd(),'public/ccsa-logo.png')),true);await recordAudit(user.id,'EXPORT','clusters',{format,clusterIds:report.clusterIds},report.cluster.id);
 return new NextResponse(new Uint8Array(result.bytes),{headers:{...headers,'Content-Type':result.type,'Content-Disposition':`attachment; filename="ccsa-fims-cluster-report.${format}"`}});
 }catch(error){return NextResponse.json({error:error instanceof ReportInputError?error.message:'Could not prepare cluster insights.'},{status:error instanceof ReportInputError?400:503,headers});}
}
