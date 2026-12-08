import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissionConstants';
import { operationsReport } from '@/lib/reporting/operations-service';
import { mayExportRecords } from '@/lib/reporting/export-access';
import { renderExport,type ExportFormat } from '@/lib/reporting/formats';
import { ReportInputError } from '@/lib/reporting/periods';
import { registryPage } from '@/lib/registry-query';
import { recordAudit } from '@/lib/audit';
import { z } from 'zod';
import type { Posting } from '@/lib/reporting/operations';
export const dynamic='force-dynamic';export const maxDuration=90;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
async function prepare(request:NextRequest,postings:Posting[]=[]){
  try{
    const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in to view operational reports.'},{status:401,headers});
    const user=session.user as {id:string;role:string;email?:string|null},permissions=await getUserPermissions(user.id),params=request.nextUrl.searchParams,kind=params.get('kind')||'activity';
    const measure=kind==='activity'?(params.get('measure')||'households'):'households',readPermission=measure==='farmers'?PERMISSIONS.FARMERS_READ:measure==='farms'?PERMISSIONS.FARMS_READ:PERMISSIONS.HOUSEHOLDS_READ;
    if(!permissions.includes(readPermission)||kind==='activity'&&!permissions.includes(PERMISSIONS.AGENTS_READ))return NextResponse.json({error:'Read access to these records is required.'},{status:403,headers});
    const format=params.get('format');
    if(format&&!['csv','xlsx','pdf'].includes(format))throw new ReportInputError('Choose CSV, Excel or PDF.');
    if(format&&!mayExportRecords(user,permissions,kind==='activity'?'agents':'households'))return NextResponse.json({error:'Your account is not authorised for bulk record exports.'},{status:403,headers});
    const report=await operationsReport(params,user,postings),table=report.document.tables[0];
    if(!format){const {page,limit}=registryPage(params,25);return NextResponse.json({...report,document:{...report.document,tables:[{...table,rows:table.rows.slice((page-1)*limit,page*limit)}]},pagination:{page,limit,total:table.rows.length,pages:Math.ceil(table.rows.length/limit)},canManageAssignments:permissions.includes(PERMISSIONS.AGENTS_UPDATE)&&permissions.includes(PERMISSIONS.CLUSTERS_READ),canExport:mayExportRecords(user,permissions,report.kind==='activity'?'agents':'households')},{headers});}
    if(format==='pdf'&&(table.rows.length>5000||table.columns.length>40))throw new ReportInputError('Narrow the PDF to at most 5,000 rows and 40 fields, or choose Excel/CSV.');
    const logo=await readFile(path.join(process.cwd(),'public','ccsa-logo.png')),result=await renderExport(report.document,format as ExportFormat,logo,true);
    await recordAudit(user.id,'EXPORT','reporting',{kind:report.kind,format,rows:table.rows.length,fields:table.columns.map(c=>c.key),asOf:report.document.generatedAt});
    return new NextResponse(new Uint8Array(result.bytes),{headers:{...headers,'Content-Type':result.type,'Content-Disposition':`attachment; filename="ccsa-fims-${report.kind}-${report.document.generatedAt.slice(0,10)}.${format}"`}});
  }catch(error){if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400,headers});console.error('Operations reporting failed',error instanceof Error?error.name:'Unknown');return NextResponse.json({error:'Could not prepare the operational report. Please retry.'},{status:503,headers});}
}
export async function GET(request:NextRequest){return prepare(request);}
// Read-only comparison: pasted coordinator rows are never applied to accounts.
async function POSTHandler(request:NextRequest){
  const schema=z.object({postings:z.array(z.object({name:z.string().trim().min(1).max(200),phone:z.string().trim().max(50),lga:z.string().trim().max(150),village:z.string().trim().max(300),sourceSheet:z.string().max(100),sourceRow:z.number().int().positive(),section:z.string().max(200).optional()})).max(1000)});
  try{const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:'Use up to 1,000 rows with name, phone, LGA and village.'},{status:400,headers});return prepare(request,input.data.postings);}catch{return NextResponse.json({error:'Invalid posting rows.'},{status:400,headers});}
}

export const POST=withMutationAudit(POSTHandler,'/api/reporting/operations');
