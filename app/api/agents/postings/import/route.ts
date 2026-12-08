import { importCoordinatorPostings,postingImportSchema } from '@/lib/posting-import';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { requireHierarchy } from '@/lib/cluster-hierarchy';
import { ReportInputError } from '@/lib/reporting/periods';
async function POSTHandler(request:NextRequest){try{
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});const actor=(session.user as {id:string}).id,permissions=await getUserPermissions(actor);
 if(!permissions.includes(PERMISSIONS.AGENTS_UPDATE)||!permissions.includes(PERMISSIONS.CLUSTERS_READ))return NextResponse.json({error:'Agent update and cluster read permission required.'},{status:403});
 const parsed=postingImportSchema.safeParse(await request.json());if(!parsed.success)throw new ReportInputError('Choose a cluster, state and valid coordinator posting rows.');await requireHierarchy();const input=parsed.data;
 const result=await importCoordinatorPostings(input,actor);return NextResponse.json(result);
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not import coordinator postings.'},{status:e instanceof ReportInputError?400:503});}}
export const POST=withMutationAudit(POSTHandler,'/api/agents/postings/import');
