import { loadEnvConfig } from '@next/env';
import assert from 'node:assert/strict';
import prisma from '../lib/prisma';
import { operationsReport } from '../lib/reporting/operations-service';
import { getDatasetReport } from '../lib/reporting/service';
import { DEFAULT_REPORT_FILTERS,REPORT_FREQUENCIES } from '../lib/reporting/catalog';
import { resolvePeriod } from '../lib/reporting/periods';
import { householdOperationalFilters,householdOrder,operationalAgentWhere } from '../lib/operational-registry';
import { hierarchyReady } from '../lib/cluster-hierarchy';
loadEnvConfig(process.cwd());
async function main(){
 const cutoff=new Date(),user={id:'operational-read-only-audit',role:'admin'},params=new URLSearchParams({start:'2026-11-06',end:'2026-12-05',asOf:cutoff.toISOString()});
 const activity=await operationsReport(params,user),table=activity.document.tables[0];
 const [independent]=await prisma.$queryRaw<{households:bigint}[]>`SELECT COUNT(*) AS households FROM households WHERE "createdAt">=TIMESTAMP '2026-11-05 23:00:00' AND "createdAt"<LEAST(TIMESTAMP '2026-12-05 23:00:00',${cutoff})`;
 assert.equal(activity.summary.householdsInPeriod,Number(independent.households));assert.equal(table.rows.reduce((n,r)=>n+Number(r.households),0)+activity.summary.unattributedHouseholds,Number(independent.households));
 for(const row of table.rows){const [count]=await prisma.$queryRaw<{count:bigint;days:bigint}[]>`SELECT COUNT(*) AS count,COUNT(DISTINCT ("createdAt"+INTERVAL '1 hour')::date) AS days FROM households WHERE "agentId"=${row.agentId} AND "createdAt">=TIMESTAMP '2026-11-05 23:00:00' AND "createdAt"<LEAST(TIMESTAMP '2026-12-05 23:00:00',${cutoff})`;assert.equal(row.households,Number(count.count));assert.equal(row.daysWorked,Number(count.days));}
 params.set('columns','name,email,households');const refined=await operationsReport(params,user);assert.deepEqual(refined.document.tables[0].columns.map(c=>c.key),['name','email','households']);assert.ok(refined.document.tables[0].rows.every(row=>Object.keys(row).length===3));params.delete('columns');
 params.set('lga','Jahun');const location=await operationsReport(params,user);const expected=await prisma.household.count({where:{lga:{contains:'Jahun',mode:'insensitive'},createdAt:{gte:new Date('2026-11-05T23:00:00Z'),lt:cutoff}}});assert.equal(location.summary.householdsInPeriod,expected);params.delete('lga');
 params.set('kind','phones');const phones=await operationsReport(params,user);assert.equal(new Set(phones.document.tables[0].rows.map(r=>r.householdId)).size,phones.summary.flaggedRecords);
 const [invalid]=await prisma.$queryRaw<{count:bigint}[]>`SELECT COUNT(*) AS count FROM households WHERE "createdAt"<${cutoff} AND "headPhone" !~ '^0(70|80|81|90|91)[0-9]{8}$'`;assert.ok(phones.summary.flaggedRecords!>=Number(invalid.count));
 const now=new Date('2026-12-05T12:00:00Z');
 for(const frequency of REPORT_FREQUENCIES){const filters={...DEFAULT_REPORT_FILTERS,preset:'custom' as const,start:'2026-11-05',end:'2026-11-08',bucket:frequency.id},report=await getDatasetReport('households',filters,user,now),period=resolvePeriod(filters,now);const total=await prisma.household.count({where:{createdAt:{gte:period.start!,lt:period.end}}});assert.equal(report.trend.reduce((n,p)=>n+p.value,0),total,`${frequency.id} buckets reconcile across WAT midnight`);}
 const numeric=await householdOperationalFilters(new URLSearchParams({min_children:'10',max_children:'20'}),{});assert.deepEqual(numeric.childrenCount,{gte:10,lte:20});await prisma.household.findMany({where:numeric,orderBy:householdOrder('children'),take:2,select:{id:true}});
 await prisma.user.findMany({where:await operationalAgentWhere(new URLSearchParams({lga:'Jahun'})),take:2,select:{id:true}});
 console.log(JSON.stringify({agentRows:table.rows.length,households:Number(independent.households),phoneReviewRows:phones.summary.flaggedRecords,frequenciesChecked:8,hierarchyReady:await hierarchyReady(),readOnly:true}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
