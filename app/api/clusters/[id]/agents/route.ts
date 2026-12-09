import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/authOptions';
import {getUserPermissions} from '@/lib/permissions';
import {PERMISSIONS as P} from '@/lib/permissionConstants';
import {clusterAgents} from '@/lib/cluster-agents';
import {ReportInputError} from '@/lib/reporting/periods';

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const session=await getServerSession(authOptions);if(!session?.user?.id)return NextResponse.json({error:'Sign in to view cluster agents.'},{status:401});const permissions=await getUserPermissions(session.user.id);if(!permissions.includes(P.CLUSTERS_READ)||!permissions.includes(P.AGENTS_READ))return NextResponse.json({error:'Cluster and agent read access are required.'},{status:403});const {id}=await params;return NextResponse.json(await clusterAgents(id,request.nextUrl.searchParams.get('includeSubclusters')!=='false',request.nextUrl.searchParams),{headers:{'Cache-Control':'private, no-store'}});}catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not load cluster agents. Retry to continue.'},{status:e instanceof ReportInputError?400:503});}
}
