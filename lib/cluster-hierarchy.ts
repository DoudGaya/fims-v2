import {validateCaptureLocation} from './location-hierarchy';
import { Prisma } from '@prisma/client';
import prisma from './prisma';
import { householdProgram } from './household-program';
import { z } from 'zod';
import { decorateClusterTree,clusterDescendants,validateParent,type ClusterNode } from './cluster-tree';
import { ReportInputError } from './reporting/periods';

let readiness:{checked:number;ready:boolean}|undefined;
export async function hierarchyReady(){if(readiness&&Date.now()-readiness.checked<30000)return readiness.ready;const [row]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public.cluster_placements') IS NOT NULL AND to_regclass('public.agent_cluster_assignments') IS NOT NULL AND to_regclass('public.household_cluster_attributions') IS NOT NULL AS ready`;readiness={checked:Date.now(),ready:!!row.ready};return readiness.ready;}
export async function requireHierarchy(){if(!await hierarchyReady())throw new ReportInputError('Cluster hierarchy requires the additive database change to be deployed. Existing records and capture APIs remain available.');}
export const placementSchema=z.object({parentClusterId:z.string().max(100).nullable().optional(),state:z.string().trim().max(100).nullable().optional(),lga:z.string().trim().max(150).nullable().optional(),ward:z.string().trim().max(200).nullable().optional(),pollingUnit:z.string().trim().max(300).nullable().optional(),locationDescription:z.string().trim().max(2000).nullable().optional()});
export type PlacementInput=z.infer<typeof placementSchema>;
export async function clusterNodes(db:Prisma.TransactionClient|typeof prisma=prisma){
  const ready=await hierarchyReady();
  const clusters=await db.cluster.findMany({select:{id:true,title:true,description:true,clusterLeadState:true,clusterLeadLGA:true,clusterLeadWard:true,clusterLeadPollingUnit:true,...(ready?{placement:true}:{})},orderBy:{title:'asc'},take:10001});
  if(clusters.length>10000)throw new ReportInputError('The cluster tree is too large for this view. Narrow the cluster scope.');
  const nodes:ClusterNode[]=clusters.map(cluster=>{const p=cluster.placement;return {id:cluster.id,title:cluster.title,parentId:p?.parentClusterId||null,state:ready?p?.state||null:cluster.clusterLeadState,lga:ready?p?.lga||null:cluster.clusterLeadLGA,ward:ready?p?.ward||null:cluster.clusterLeadWard,pollingUnit:ready?p?.pollingUnit||null:cluster.clusterLeadPollingUnit,locationDescription:p?.locationDescription??cluster.description};});
  return {ready,nodes:decorateClusterTree(nodes)};
}
export async function writePlacement(db:Prisma.TransactionClient,id:string,input:PlacementInput,actor:string){
  await db.$executeRaw`SELECT pg_advisory_xact_lock(62260501)`;
  const {nodes}=await clusterNodes(db),previous=await db.clusterPlacement.findUnique({where:{clusterId:id}});
  const data={...input,parentClusterId:input.parentClusterId===undefined?previous?.parentClusterId||null:input.parentClusterId||null};
  try{validateParent(nodes,id,data.parentClusterId);decorateClusterTree(nodes.map(n=>n.id===id?{...n,parentId:data.parentClusterId}:n));}catch(error){throw new ReportInputError(error instanceof Error?error.message:'Invalid parent cluster.');}
  Object.assign(data,await validateCaptureLocation({state:data.state||'',lga:data.lga||'',ward:data.ward||'',pollingUnit:data.pollingUnit||''}));
  if(!data.locationDescription?.trim())throw new ReportInputError('Describe the operational location or a nearby landmark.');
  const placement=await db.clusterPlacement.upsert({where:{clusterId:id},create:{clusterId:id,...data},update:data});
  await db.auditLog.create({data:{action:'CLUSTER_LOCATION_UPDATE',tableName:'cluster_placements',recordId:id,userId:actor,oldValues:previous?{parentClusterId:previous.parentClusterId,state:previous.state,lga:previous.lga}:Prisma.JsonNull,newValues:{parentClusterId:placement.parentClusterId,state:placement.state,lga:placement.lga,ward:placement.ward,pollingUnit:placement.pollingUnit}}});
  return placement;
}
export async function clusterScope(id:string){const {ready,nodes}=await clusterNodes();const ids=clusterDescendants(nodes,id);if(!ids.length)throw new ReportInputError('Cluster not found.');return {ready,ids,nodes};}
export async function resolveCaptureCluster(userId:string,location:{state:string;lga:string;ward:string;pollingUnit:string},requestedClusterId?:string|null){
  if(!await hierarchyReady()){if(requestedClusterId)throw new ReportInputError('Cluster assignment is not available until the database update is deployed.');return null;}
  const program=await householdProgram();
  const allowed=program?(await clusterScope(program.clusterId)).ids:null;
  const now=new Date(),assignments=await prisma.agentClusterAssignment.findMany({where:{userId,...(allowed?{clusterId:{in:allowed}}:{}),startsAt:{lte:now},OR:[{endsAt:null},{endsAt:{gt:now}}]},include:{cluster:{include:{placement:true}}}});
  if(requestedClusterId){const matches=assignments.filter(a=>a.clusterId===requestedClusterId);if(matches.length!==1)throw new ReportInputError('Choose one of your active cluster assignments.');return {clusterId:requestedClusterId,assignmentId:matches[0].id,source:'EXPLICIT_CAPTURE'};}
  const key=(value:string|null|undefined)=>(value||'').trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
  const matching=assignments.filter(a=>{const p=a.cluster.placement;return (['state','lga','ward','pollingUnit'] as const).every(field=>{const value=a[field]||p?.[field];return !value||key(value)===key(location[field]);});});
  return matching.length===1?{clusterId:matching[0].clusterId,assignmentId:matching[0].id,source:'MATCHED_POSTING'}:program?{clusterId:program.clusterId,assignmentId:null,source:'PROGRAM_DEFAULT'}:null;
}
