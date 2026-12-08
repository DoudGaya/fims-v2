import prisma from './prisma';
import { requireHierarchy,hierarchyReady } from './cluster-hierarchy';
import { AGENT_OPERATION_SELECT } from './reporting/operations-service';
import { AGENT_ROLES } from './reporting/catalog';
import { reconcilePostings,locationKey } from './reporting/operations';
import { ReportInputError } from './reporting/periods';
import { z } from 'zod';
export const postingImportSchema=z.object({clusterId:z.string().min(1).max(100),state:z.string().trim().min(1).max(100),preview:z.boolean().default(true),postings:z.array(z.object({name:z.string().trim().min(1).max(200),phone:z.string().max(50),lga:z.string().trim().min(1).max(150),village:z.string().trim().min(1).max(300),sourceSheet:z.string().max(100),sourceRow:z.number().int().positive(),section:z.string().max(200).optional()})).min(1).max(1000)});

export async function importCoordinatorPostings(input:z.infer<typeof postingImportSchema>,actor:string|null){
 const ready=await hierarchyReady();if(!input.preview)await requireHierarchy();
 return prisma.$transaction(async tx=>{
  const cluster=await tx.cluster.findUnique({where:{id:input.clusterId},select:{id:true}});if(!cluster)throw new ReportInputError('Choose an existing cluster.');
  const agents=await tx.user.findMany({where:{role:{in:AGENT_ROLES}},select:AGENT_OPERATION_SELECT}),matches=reconcilePostings(agents,input.postings),created:string[]=[],skipped:string[]=[];
  for(const row of matches.filter(r=>r.confirmed&&r.matchedAgentId).sort((a,b)=>a.matchedAgentId!.localeCompare(b.matchedAgentId!))){
   const userId=row.matchedAgentId!;if(!input.preview)await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
   const existing=ready?await tx.agentClusterAssignment.findMany({where:{userId,clusterId:input.clusterId,endsAt:null}}):[];
   if(existing.some(p=>locationKey(p.state)===locationKey(input.state)&&locationKey(p.lga)===locationKey(row.lga)&&locationKey(p.locationDescription?.split('\n')[0])===locationKey(row.village))){skipped.push(userId);continue;}
   if(input.preview){created.push(userId);continue;}
   const hasPrimary=await tx.agentClusterAssignment.count({where:{userId,isPrimary:true,endsAt:null}});
   const posting=await tx.agentClusterAssignment.create({data:{userId,clusterId:input.clusterId,state:input.state,lga:row.lga,locationDescription:`${row.village}\nCoordinator list: ${row.sourceSheet}, row ${row.sourceRow}`,isPrimary:hasPrimary===0,createdById:actor}});
   await tx.auditLog.create({data:{userId:actor,action:'COORDINATOR_POSTING_IMPORTED',tableName:'agent_cluster_assignments',recordId:posting.id,newValues:{agentId:userId,clusterId:input.clusterId,sourceSheet:row.sourceSheet,sourceRow:row.sourceRow,identityMatch:row.status,historicalAttributionUnchanged:true}}});created.push(userId);
  }
  return {preview:input.preview,confirmed:matches.filter(m=>m.confirmed).length,created:created.length,alreadyAssigned:skipped.length,needsIdentityReview:matches.filter(m=>!m.confirmed).map(m=>({sourceRow:m.sourceRow,name:m.name,status:m.status})),note:'Only unique phone-confirmed identities are assigned. Missing wards and polling units stay blank. Postings begin now; historical captures are unchanged.'};
 },{timeout:60000});
}
