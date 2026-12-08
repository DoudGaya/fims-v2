/** Read-only, explicitly selected source extract for the 5 December CEO reports. */
import { loadEnvConfig } from '@next/env';
import { Prisma } from '@prisma/client';
import { writeFile } from 'node:fs/promises';
import prisma from '../../lib/prisma';
loadEnvConfig(process.cwd());

async function main(){
  const root=process.env.FIMS_AUDIT_DIR;if(!root)throw new Error('Set FIMS_AUDIT_DIR to a private output directory before extracting personal data.');
  const generatedAt=new Date();
  const snapshot=await prisma.$transaction(async db=>{
    const agents=await db.user.findMany({where:{OR:[{role:{in:['agent','field_agent','household_agent','survey_agent','data_correction_agent','agri_business_agent']}},{capturedHouseholds:{some:{}}}]},select:{id:true,firstName:true,lastName:true,displayName:true,email:true,phoneNumber:true,role:true,isActive:true,createdAt:true,agent:{select:{firstName:true,lastName:true,phone:true,alternativePhone:true,state:true,localGovernment:true,ward:true,pollingUnit:true,assignedState:true,assignedLGA:true,assignedWards:true,address:true,status:true}}}});
    const households=await db.household.findMany({where:{createdAt:{lt:generatedAt}},select:{id:true,houseNumber:true,state:true,lga:true,ward:true,pollingUnit:true,address:true,headFirstName:true,headMiddleName:true,headLastName:true,headPhone:true,headPhoneVerified:true,wivesCount:true,childrenCount:true,otherDependentsCount:true,totalHouseholdMembers:true,hasLivestock:true,cattleCount:true,horsesCount:true,sheepCount:true,goatsCount:true,poultryCount:true,donkeysCount:true,otherAnimalsCount:true,totalAnimalsCount:true,livestockNotes:true,telcoProviders:true,networkType:true,hasPUE:true,agentId:true,offlineId:true,createdAt:true,syncedAt:true,interventionStatus:true},orderBy:[{createdAt:'asc'},{id:'asc'}]});
    const clusters=await db.cluster.findMany({select:{id:true,title:true,subCluster:true,description:true,clusterLeadState:true,clusterLeadLGA:true,clusterLeadWard:true,clusterLeadPollingUnit:true}});
    const reconciliation=await db.$queryRaw<Record<string,unknown>[]>(Prisma.sql`SELECT
      (SELECT COUNT(*) FROM farmers) AS farmers,
      (SELECT COUNT(*) FROM farms) AS farms,
      (SELECT COUNT(DISTINCT "farmerId") FROM farms) AS farmers_with_farms,
      (SELECT COUNT(*) FROM farmers f WHERE NOT EXISTS (SELECT 1 FROM farms p WHERE p."farmerId"=f.id)) AS farmers_without_farms,
      (SELECT COUNT(*) FROM farms p WHERE NOT EXISTS (SELECT 1 FROM farmers f WHERE f.id=p."farmerId")) AS orphan_farms,
      (SELECT COUNT(*) FROM (SELECT "farmerId" FROM farms GROUP BY "farmerId" HAVING COUNT(*)>1) x) AS farmers_with_multiple_farms,
      (SELECT JSONB_AGG(x) FROM (SELECT status,COUNT(*) AS count FROM farmers GROUP BY status) x) AS farmer_statuses,
      (SELECT JSONB_AGG(x) FROM (SELECT f.status,COUNT(*) AS count FROM farms p JOIN farmers f ON f.id=p."farmerId" GROUP BY f.status) x) AS farms_by_farmer_status`);
    return {agents,households,clusters,reconciliation:reconciliation[0]};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:90000});
  const output={generatedAt:generatedAt.toISOString(),period:{start:'2026-11-06',end:'2026-12-05',timezone:'Africa/Lagos',basis:'Household record creation date; current saved attributes'},...snapshot};
  await writeFile(`${root}/fims-source.json`,JSON.stringify(output,(_key,value)=>typeof value==='bigint'?Number(value):value));
  console.log(JSON.stringify({generatedAt:output.generatedAt,agents:snapshot.agents.length,households:snapshot.households.length,clusters:snapshot.clusters.length,reconciliation:snapshot.reconciliation},(_key,value)=>typeof value==='bigint'?Number(value):value));
}
main().catch(error=>{console.error(error instanceof Error?error.name:'Source query failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
