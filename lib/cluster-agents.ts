import prisma from './prisma';
import {clusterScope} from './cluster-hierarchy';
import {householdClusterWhere,householdProgram} from './household-program';
import {AGENT_ROLES} from './reporting/catalog';

/** Explicit postings and recorded associations are distinct from historical capture contributions. */
export async function clusterAgents(clusterId:string,includeSubclusters:boolean,params:URLSearchParams){
 const scope=await clusterScope(clusterId),ids=includeSubclusters?scope.ids:[clusterId],now=new Date();
 const page=Math.max(1,Math.floor(Number(params.get('page'))||1)),limit=Math.min(100,Math.max(1,Math.floor(Number(params.get('limit'))||20))),search=(params.get('search')||'').trim().slice(0,100).toLowerCase();
 return prisma.$transaction(async db=>{
  const householdWhere=await householdClusterWhere(ids,scope.ready,db),program=await householdProgram(db);
  const [postings,farmerCounts,householdCounts,legacy,programmeAgents]=await Promise.all([
   scope.ready?db.agentClusterAssignment.findMany({where:{clusterId:{in:ids},startsAt:{lte:now},OR:[{endsAt:null},{endsAt:{gt:now}}]},select:{id:true,userId:true,clusterId:true,state:true,lga:true,ward:true,pollingUnit:true,isPrimary:true,cluster:{select:{title:true}}},orderBy:{startsAt:'desc'}}):[],
   db.farmer.groupBy({by:['agentId'],where:{clusterId:{in:ids},agentId:{not:null}},_count:{_all:true}}),
   db.household.groupBy({by:['agentId'],where:{AND:[householdWhere,{agentId:{not:null}}]},_count:{_all:true}}),
   db.agent.findMany({where:{address:{contains:'Cluster:',mode:'insensitive'}},select:{userId:true,address:true}}),
   program&&ids.includes(program.clusterId)?db.user.findMany({where:{role:'household_agent'},select:{id:true}}):[]
  ]);
  const farmers=new Map(farmerCounts.filter(r=>r.agentId).map(r=>[r.agentId!,r._count._all])),households=new Map(householdCounts.filter(r=>r.agentId).map(r=>[r.agentId!,r._count._all]));
  const legacyIds=new Set<string>();
  for(const row of legacy)for(const line of (row.address||'').split(/\r?\n/)){const tag=/^\s*Cluster:\s*(.+?)\s*$/i.exec(line)?.[1];if(!tag)continue;const matches=scope.nodes.filter(n=>n.id===tag||n.title.trim().toLowerCase()===tag.toLowerCase()||n.path?.trim().toLowerCase()===tag.toLowerCase());if(matches.length===1&&ids.includes(matches[0].id))legacyIds.add(row.userId);}
  const postedIds=new Set(postings.map(p=>p.userId)),programmeIds=new Set(programmeAgents.map(u=>u.id));
  const candidates=[...new Set([...postedIds,...farmers.keys(),...households.keys(),...legacyIds,...programmeIds])];
  const accounts=await db.user.findMany({where:{id:{in:candidates},role:{in:AGENT_ROLES}},select:{id:true,displayName:true,firstName:true,lastName:true,email:true,phoneNumber:true,role:true,isActive:true,agent:{select:{phone:true,status:true}}}});
  const rows=accounts.map(u=>({id:u.id,name:u.displayName||[u.firstName,u.lastName].filter(Boolean).join(' ')||u.email,email:u.email,phone:u.agent?.phone||u.phoneNumber,role:u.role,isActive:u.isActive,farmerCaptures:farmers.get(u.id)||0,householdCaptures:households.get(u.id)||0,postings:postings.filter(p=>p.userId===u.id),basis:[...(postedIds.has(u.id)?['Current posting']:[]),...(legacyIds.has(u.id)?['Recorded cluster']:[]),...(programmeIds.has(u.id)?['Household programme']:[]),...(farmers.has(u.id)||households.has(u.id)?['Capture contributor']:[])]})).filter(row=>(params.get('membership')!=='postings'||row.postings.length>0)&&(!search||[row.name,row.email,row.phone].filter(Boolean).some(v=>v!.toLowerCase().includes(search)))).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return {items:rows.slice((page-1)*limit,page*limit),total:rows.length,page,pages:Math.max(1,Math.ceil(rows.length/limit)),limit,includeSubclusters,notes:'Each agent appears once. Capture contribution and confirmed programme membership do not establish a current operational posting.'};
 },{timeout:30000});
}
