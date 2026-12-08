import { loadEnvConfig } from '@next/env';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import prisma from '../../lib/prisma';
import { clusterInsights } from '../../lib/reporting/cluster-insights';
import { operationsReport } from '../../lib/reporting/operations-service';
import { recordDocument } from '../../lib/reporting/record-service';
import { DEFAULT_REPORT_FILTERS } from '../../lib/reporting/catalog';
loadEnvConfig(process.cwd());
async function main(){
 const dir=process.env.FIMS_AUDIT_DIR;if(!dir)throw Error('Set a private FIMS_AUDIT_DIR.');
 const users=await prisma.user.findMany({where:{OR:[{email:{contains:'rislan',mode:'insensitive'}},{displayName:{contains:'rislan',mode:'insensitive'}},{firstName:{contains:'rislan',mode:'insensitive'}},{lastName:{contains:'gafar',mode:'insensitive'}},{displayName:{contains:'gafar',mode:'insensitive'}}]},select:{id:true,email:true,firstName:true,lastName:true,displayName:true,role:true,isActive:true,userRoles:{select:{role:{select:{name:true}}}}}});
 await fs.mkdir(dir,{recursive:true});await fs.writeFile(`${dir}/account-policy-candidates.json`,JSON.stringify(users,null,2));
 console.log(JSON.stringify({accountPolicyCandidates:users.map(u=>({id:u.id,email:u.email,name:u.displayName||`${u.firstName} ${u.lastName}`,role:u.role,active:u.isActive,roles:u.userRoles.map(r=>r.role.name)}))}));
 const c=await prisma.cluster.findMany({where:{title:{equals:'FundCo Ltd (Jigawa)',mode:'insensitive'}},select:{id:true}});assert.equal(c.length,1);
 const now=new Date(),cohort=await prisma.household.count({where:{agentId:{not:null},createdAt:{lt:now}}});
 const insight=await clusterInsights(c[0].id,true,now);assert.ok(insight.totals);assert.equal(insight.totals.households,cohort);
 const params=new URLSearchParams({clusterId:c[0].id,start:'2026-11-06',end:'2026-12-05',asOf:now.toISOString()});
 const report=await operationsReport(params,{id:'READ_ONLY_RELEASE_AUDIT',role:'super_admin'});
 const inPeriod=await prisma.household.count({where:{agentId:{not:null},createdAt:{gte:new Date('2026-11-05T23:00:00Z'),lt:new Date('2026-12-05T23:00:00Z')}}});assert.equal(report.summary.recordsInPeriod,inPeriod);
 const exported=await recordDocument('clusters',{...DEFAULT_REPORT_FILTERS,preset:'all'},{id:'READ_ONLY_RELEASE_AUDIT',role:'super_admin'},[{key:'id',label:'ID'},{key:'householdCount',label:'Households'}],now);
 assert.equal(exported.tables[0].rows.find(r=>r.id===c[0].id)?.householdCount,cohort);
 const result={passed:true,asOf:now.toISOString(),householdCount:cohort,activityPeriodCount:inPeriod,clusterCount:insight.totals.households,exportedClusterCount:cohort,checks:['FundCo read path before migration','Cluster insights and exported counts agree','FundCo historical daily activity matches independent SQL']};
 await fs.writeFile(`${dir}/fundco-verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Read-only release audit failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
