import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { assetReport } from '@/lib/reporting/asset-service';
import { mayExportRecords } from '@/lib/reporting/export-access';
import { renderExport,type ExportFormat } from '@/lib/reporting/formats';
import { ReportInputError } from '@/lib/reporting/periods';
import { recordAudit } from '@/lib/audit';
import { registryPage } from '@/lib/registry-query';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const dynamic='force-dynamic';export const maxDuration=90;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function GET(request:NextRequest){try{
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});
 const user=session.user as {id:string;role:string;email?:string},permissions=await getUserPermissions(user.id),params=request.nextUrl.searchParams,dataset=params.get('dataset')==='farms'?'farms':'households';
 if(!permissions.includes(dataset==='farms'?PERMISSIONS.FARMS_READ:PERMISSIONS.HOUSEHOLDS_READ))return NextResponse.json({error:'Record read permission required.'},{status:403,headers});
 const format=params.get('format');if(format&&!['csv','xlsx','pdf'].includes(format))throw new ReportInputError('Choose CSV, Excel or PDF.');
 const canExport=mayExportRecords(user,permissions,dataset);if(format&&!canExport)return NextResponse.json({error:'Bulk export permission required.'},{status:403,headers});
 const report=await assetReport(params,user),table=report.document.tables[0];
 if(!format){const {page,limit}=registryPage(params,25);return NextResponse.json({...report,document:{...report.document,tables:[{...table,rows:table.rows.slice((page-1)*limit,page*limit)}]},canExport,pagination:{page,limit,total:table.rows.length,pages:Math.ceil(table.rows.length/limit)}},{headers});}
 if(format==='pdf'&&table.rows.length>5000)throw new ReportInputError('Narrow the PDF to 5,000 rows or fewer.');
 const result=await renderExport(report.document,format as ExportFormat,await readFile(path.join(process.cwd(),'public','ccsa-logo.png')),true);
 await recordAudit(user.id,'EXPORT','asset_review',{dataset,profileId:params.get('profileId'),asOf:report.document.generatedAt,format,rows:table.rows.length,fields:table.columns.map(c=>c.key)});
 return new NextResponse(new Uint8Array(result.bytes),{headers:{...headers,'Content-Type':result.type,'Content-Disposition':`attachment; filename="ccsa-fims-asset-review.${format}"`}});
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Asset review unavailable. Please retry.'},{status:e instanceof ReportInputError?400:503,headers});}}
