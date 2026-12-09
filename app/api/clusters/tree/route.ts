import {withMutationAudit} from '@/lib/request-audit';
import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/authOptions';
import {getUserPermissions} from '@/lib/permissions';
import {PERMISSIONS} from '@/lib/permissionConstants';
import {clusterNodes,placementSchema,requireHierarchy,writePlacement} from '@/lib/cluster-hierarchy';
import {clusterProfileData} from '@/lib/cluster-editor';
import prisma from '@/lib/prisma';
import {ReportInputError} from '@/lib/reporting/periods';
export const dynamic='force-dynamic';
export async function GET(){try{const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in to view clusters.'},{status:401});const permissions=await getUserPermissions((session.user as {id:string}).id);if(!permissions.some(p=>[PERMISSIONS.CLUSTERS_READ,PERMISSIONS.AGENTS_READ].includes(p as typeof PERMISSIONS.CLUSTERS_READ)))return NextResponse.json({error:'Cluster read access is required.'},{status:403});return NextResponse.json(await clusterNodes(),{headers:{'Cache-Control':'private, no-store'}});}catch{return NextResponse.json({error:'Could not load the cluster hierarchy.'},{status:503});}}
async function POSTHandler(request:NextRequest){try{
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in to create clusters.'},{status:401});const actor=(session.user as {id:string}).id;
 if(!(await getUserPermissions(actor)).includes(PERMISSIONS.CLUSTERS_CREATE))return NextResponse.json({error:'Cluster creation access is required.'},{status:403});
 await requireHierarchy();const body=await request.json(),parsed=placementSchema.safeParse(body.placement||body);if(!parsed.success)throw new ReportInputError('Check the operational location fields.');
 const result=await prisma.$transaction(async db=>{
  await db.$executeRaw`SELECT pg_advisory_xact_lock(62260501)`;
  const parent=parsed.data.parentClusterId?await db.cluster.findUnique({where:{id:parsed.data.parentClusterId}}):null;
  if(parsed.data.parentClusterId&&!parent)throw new ReportInputError('Choose an existing parent cluster.');
  const inherited=parent&&!body.clusterLeadFirstName&&!body.leadFirstName?{clusterLeadFirstName:parent.clusterLeadFirstName,clusterLeadLastName:parent.clusterLeadLastName,clusterLeadEmail:parent.clusterLeadEmail,clusterLeadPhone:parent.clusterLeadPhone}:{};
  const profile={...inherited,...body,clusterLeadFirstName:body.clusterLeadFirstName||body.leadFirstName||inherited.clusterLeadFirstName,clusterLeadLastName:body.clusterLeadLastName||body.leadLastName||inherited.clusterLeadLastName,clusterLeadEmail:body.clusterLeadEmail||body.leadEmail||inherited.clusterLeadEmail,clusterLeadPhone:body.clusterLeadPhone||body.leadPhone||inherited.clusterLeadPhone};
  const data=clusterProfileData(profile);if(await db.cluster.findFirst({where:{title:{equals:data.title,mode:'insensitive'}}}))throw new ReportInputError('A cluster with this name already exists.');
  const cluster=await db.cluster.create({data});await writePlacement(db,cluster.id,parsed.data,actor);return cluster;
 },{timeout:30000});return NextResponse.json(result,{status:201});
 }catch(error){if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({error:'Could not create this cluster.'},{status:503});}}
export const POST=withMutationAudit(POSTHandler,'/api/clusters/tree');
