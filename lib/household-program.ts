import type { Prisma } from '@prisma/client';
import prisma from './prisma';

export const HOUSEHOLD_PROGRAM_KEY='household_enrollment';
export const FUNDCO_AUTHORITY='Programme ownership confirmed by the FIMS administrator on 8 December 2026: agent household enrollments belong to FundCo.';
type Db=Prisma.TransactionClient|typeof prisma;
export async function householdProgram(db:Db=prisma){
  const [available]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public.household_programs') IS NOT NULL AS ready`;
  if(available.ready){
    const policy=await db.householdProgram.findUnique({where:{key:HOUSEHOLD_PROGRAM_KEY},include:{cluster:{select:{id:true,title:true}}}});
    if(policy)return policy.enabled?{clusterId:policy.clusterId,title:policy.cluster.title,authority:policy.authority,persisted:true}:null;
  }
  // Transitional read support for the explicitly confirmed existing programme.
  // Never infer ownership from personal addresses or changing agent postings.
  const matches=await db.cluster.findMany({where:{title:{equals:'FundCo Ltd (Jigawa)',mode:'insensitive'}},select:{id:true,title:true}});
  return matches.length===1?{clusterId:matches[0].id,title:matches[0].title,authority:FUNDCO_AUTHORITY,persisted:false}:null;
}
export async function householdClusterWhere(ids:string[],ready:boolean,db:Db=prisma):Promise<Prisma.HouseholdWhereInput>{
  const program=await householdProgram(db),includesProgram=!!program&&ids.includes(program.clusterId);
  if(!ready)return includesProgram?{agentId:{not:null}}:{id:{in:[]}};
  return {OR:[{clusterAttribution:{clusterId:{in:ids}}},...(includesProgram?[{clusterAttribution:null,agentId:{not:null}}]:[])]};
}
