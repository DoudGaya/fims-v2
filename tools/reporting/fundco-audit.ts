import { loadEnvConfig } from '@next/env';
import fs from 'node:fs/promises';
import prisma from '../../lib/prisma';
loadEnvConfig(process.cwd());
async function main(){
 const [ready]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public.household_cluster_attributions') IS NOT NULL AS ready`;
 const snapshot=await prisma.$transaction(async db=>{
  const clusters=await db.cluster.findMany({select:{id:true,title:true,description:true,_count:{select:{farmers:true}}}});
  const fundco=clusters.filter(c=>c.title.replace(/[^a-z]/gi,'').toLowerCase().includes('fundco'));
  const [households,agents,locations]=await Promise.all([
   db.household.groupBy({by:['agentId'],_count:{_all:true}}),
   db.user.findMany({where:{OR:[{capturedHouseholds:{some:{}}},{role:'household_agent'}]},select:{id:true,role:true,agent:{select:{address:true,assignedState:true,assignedLGA:true,assignedWards:true}}}}),
   db.household.groupBy({by:['state','lga'],_count:{_all:true}})
  ]);
  const attributions=ready.ready?await db.householdClusterAttribution.groupBy({by:['clusterId','source'],_count:{_all:true}}):[];
  return {clusters,fundco,households,agents:agents.map(a=>({id:a.id,role:a.role,legacyCluster:a.agent?.address?.match(/(?:^|\n)Cluster:\s*([^\n]+)/i)?.[1]?.trim()||null,assignedState:a.agent?.assignedState,assignedLGA:a.agent?.assignedLGA,households:households.find(h=>h.agentId===a.id)?._count._all||0})),locations,attributions};
 },{isolationLevel:'RepeatableRead',timeout:60000});
 const directory=process.env.FIMS_AUDIT_DIR;if(!directory)throw Error('Set a private FIMS_AUDIT_DIR.');await fs.mkdir(directory,{recursive:true});
 const result={generatedAt:new Date().toISOString(),hierarchyReady:ready.ready,...snapshot};await fs.writeFile(`${directory}/fundco-audit.json`,JSON.stringify(result,null,2));
 console.log(JSON.stringify({fundco:snapshot.fundco,totalHouseholds:snapshot.households.reduce((n,h)=>n+h._count._all,0),unattributedAgent:snapshot.households.find(h=>!h.agentId)?._count._all||0,agentGroups:snapshot.agents.length,legacyClusters:[...new Set(snapshot.agents.map(a=>a.legacyCluster))],hierarchyReady:ready.ready,locations:snapshot.locations,attributions:snapshot.attributions}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Audit failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
