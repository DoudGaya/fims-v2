import {validateCaptureLocation} from '@/lib/location-hierarchy';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { getUserPermissions } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissionConstants';
import { hierarchyReady,requireHierarchy } from '@/lib/cluster-hierarchy';
import { AGENT_ROLES } from '@/lib/reporting/catalog';
import { ReportInputError } from '@/lib/reporting/periods';
const schema=z.object({clusterId:z.string().min(1).max(100),state:z.string().trim().max(100).optional(),lga:z.string().trim().max(150).optional(),ward:z.string().trim().max(200).optional(),pollingUnit:z.string().trim().max(300).optional(),locationDescription:z.string().trim().max(2000).optional(),isPrimary:z.boolean().optional(),startsAt:z.string().optional(),endsAt:z.string().nullable().optional()});
async function actor(permission:string,id:string,allowSelf=false){const session=await getServerSession(authOptions);if(!session?.user)return {error:NextResponse.json({error:'Sign in to access postings.'},{status:401})};const user=session.user as {id:string},permissions=await getUserPermissions(user.id);if(!permissions.includes(permission)&&!(allowSelf&&user.id===id))return {error:NextResponse.json({error:'Agent posting access is required.'},{status:403})};return {id:user.id};}
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}){try{const {id}=await params,user=await actor(PERMISSIONS.AGENTS_READ,id,true);if('error'in user)return user.error;const ready=await hierarchyReady();const assignments=ready?await prisma.agentClusterAssignment.findMany({where:{userId:id},include:{cluster:{select:{id:true,title:true,placement:true}}},orderBy:[{isPrimary:'desc'},{startsAt:'desc'}]}):[];return NextResponse.json({ready,assignments},{headers:{'Cache-Control':'private, no-store'}});}catch{return NextResponse.json({error:'Could not load agent postings.'},{status:503});}}
async function POSTHandler(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{const {id}=await params,user=await actor(PERMISSIONS.AGENTS_UPDATE,id);if('error'in user)return user.error;await requireHierarchy();const parsed=schema.safeParse(await request.json());if(!parsed.success)throw new ReportInputError('Choose a cluster and valid posting fields.');const data=parsed.data,startsAt=data.startsAt?new Date(data.startsAt):new Date(),endsAt=data.endsAt?new Date(data.endsAt):null;if(!Number.isFinite(startsAt.getTime())||endsAt&&(!Number.isFinite(endsAt.getTime())||endsAt<=startsAt))throw new ReportInputError('Use valid posting dates with the end after the start.');const assignment=await prisma.$transaction(async db=>{
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
  const agent=await db.user.findUnique({where:{id},select:{role:true}});if(!agent||!AGENT_ROLES.includes(agent.role))throw new ReportInputError('Choose an existing field agent.');
  const cluster=await db.cluster.findUnique({where:{id:data.clusterId},include:{placement:true}});if(!cluster)throw new ReportInputError('Choose an existing cluster or subcluster.');
  const p=cluster.placement,location={state:data.state||p?.state||null,lga:data.lga||p?.lga||null,ward:data.ward||p?.ward||null,pollingUnit:data.pollingUnit||p?.pollingUnit||null,locationDescription:data.locationDescription||null};
  Object.assign(location,await validateCaptureLocation({state:location.state||'',lga:location.lga||'',ward:location.ward||'',pollingUnit:location.pollingUnit||''}));
  const duplicate=await db.agentClusterAssignment.findFirst({where:{userId:id,clusterId:data.clusterId,state:location.state,lga:location.lga,ward:location.ward,pollingUnit:location.pollingUnit,endsAt:null}});if(duplicate)throw new ReportInputError('This active posting already exists.');
  const existing=await db.agentClusterAssignment.count({where:{userId:id,endsAt:null,isPrimary:true}}),isPrimary=data.isPrimary||existing===0;
  if(isPrimary)await db.agentClusterAssignment.updateMany({where:{userId:id,isPrimary:true,endsAt:null},data:{isPrimary:false}});
  const result=await db.agentClusterAssignment.create({data:{userId:id,clusterId:data.clusterId,...location,startsAt,endsAt,isPrimary,createdById:user.id}});
  await db.auditLog.create({data:{action:'AGENT_POSTING_ADD',tableName:'agent_cluster_assignments',recordId:result.id,userId:user.id,newValues:{agentId:id,clusterId:data.clusterId,...location,startsAt:startsAt.toISOString(),endsAt:endsAt?.toISOString()||null,isPrimary}}});return result;
  });return NextResponse.json(assignment,{status:201});}catch(error){if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({error:'Could not save this posting.'},{status:503});}}
async function DELETEHandler(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{const {id}=await params,user=await actor(PERMISSIONS.AGENTS_UPDATE,id);if('error'in user)return user.error;await requireHierarchy();const assignmentId=request.nextUrl.searchParams.get('assignmentId');if(!assignmentId)throw new ReportInputError('Choose a posting to end.');await prisma.$transaction(async db=>{const row=await db.agentClusterAssignment.findFirst({where:{id:assignmentId,userId:id,endsAt:null}});if(!row)throw new ReportInputError('This posting is not active.');const now=new Date();if(row.startsAt>=now)throw new ReportInputError('A future posting cannot be ended before it starts.');await db.agentClusterAssignment.update({where:{id:row.id},data:{endsAt:now,isPrimary:false}});await db.auditLog.create({data:{action:'AGENT_POSTING_END',tableName:'agent_cluster_assignments',recordId:row.id,userId:user.id,newValues:{agentId:id,endsAt:now.toISOString()}}});});return NextResponse.json({success:true});}catch(error){if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({error:'Could not end this posting.'},{status:503});}}

export const POST=withMutationAudit(POSTHandler,'/api/agents/[id]/assignments');

export const DELETE=withMutationAudit(DELETEHandler,'/api/agents/[id]/assignments');
