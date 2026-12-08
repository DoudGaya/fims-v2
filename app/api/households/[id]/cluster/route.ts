import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { hierarchyReady,requireHierarchy } from '@/lib/cluster-hierarchy';
import { ReportInputError } from '@/lib/reporting/periods';
import { invalidateByPrefix } from '@/lib/cache';
export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});const permissions=await getUserPermissions((session.user as {id:string}).id);if(!permissions.includes(PERMISSIONS.HOUSEHOLDS_READ))return NextResponse.json({error:'Household read access required.'},{status:403});
 const ready=await hierarchyReady();return NextResponse.json({ready,attribution:ready?await prisma.householdClusterAttribution.findUnique({where:{householdId:(await params).id},include:{cluster:{select:{id:true,title:true}}}}):null},{headers:{'Cache-Control':'private, no-store'}});
}
async function PUTHandler(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});const user=session.user as {id:string},permissions=await getUserPermissions(user.id);if(!permissions.includes(PERMISSIONS.HOUSEHOLDS_UPDATE)||!permissions.includes(PERMISSIONS.CLUSTERS_READ))return NextResponse.json({error:'Household update and cluster read access required.'},{status:403});await requireHierarchy();
 const {clusterId,reason}=await req.json();if(typeof clusterId!=='string'||typeof reason!=='string'||reason.trim().length<5||reason.length>1000)throw new ReportInputError('Choose a cluster and describe the field evidence for this attribution.');const {id}=await params;
 if(!await prisma.cluster.findUnique({where:{id:clusterId},select:{id:true}}))throw new ReportInputError('Cluster not found.');if(!await prisma.household.findUnique({where:{id},select:{id:true}}))return NextResponse.json({error:'Household not found.'},{status:404});
 const record=await prisma.$transaction(async db=>{const previous=await db.householdClusterAttribution.findUnique({where:{householdId:id}});const result=await db.householdClusterAttribution.upsert({where:{householdId:id},create:{householdId:id,clusterId,source:'ADMIN_VERIFIED',createdById:user.id},update:{clusterId,assignmentId:null,source:'ADMIN_VERIFIED',createdById:user.id}});await db.auditLog.create({data:{userId:user.id,action:'HOUSEHOLD_CLUSTER_VERIFIED',tableName:'household_cluster_attributions',recordId:id,oldValues:{clusterId:previous?.clusterId||null},newValues:{clusterId,reason:reason.trim()}}});return result;});await invalidateByPrefix('fims:v1:households');return NextResponse.json(record);
 }catch(error){return NextResponse.json({error:error instanceof ReportInputError?error.message:'Could not save cluster attribution.'},{status:error instanceof ReportInputError?400:503});}
}

export const PUT=withMutationAudit(PUTHandler,'/api/households/[id]/cluster');
