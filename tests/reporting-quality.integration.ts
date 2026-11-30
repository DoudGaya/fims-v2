import { loadEnvConfig } from '@next/env';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { DEFAULT_REPORT_FILTERS, type DatasetId } from '../lib/reporting/catalog';
import { getDatasetReport } from '../lib/reporting/service';
import { resolvePeriod } from '../lib/reporting/periods';
import { rateLabel } from '../lib/reporting/rates';
loadEnvConfig(process.cwd());

// Independent exception queries, separate from the production definition catalog.
const blank=(field:string)=>`COALESCE(LENGTH(TRIM(${field})),0)=0`;
const invalidGeo=(lat:string,lng:string)=>`${lat} IS NULL OR ${lng} IS NULL OR ABS(${lat})>90 OR ABS(${lng})>180 OR (${lat}=0 AND ${lng}=0)`;
const cases:Partial<Record<DatasetId,{from:string;date:string;conditions:string[];basis?:string}>>={
  farmers:{from:'farmers r',date:'createdAt',conditions:[blank('r.state'),'r."clusterId" IS NULL',invalidGeo('r.latitude','r.longitude')]},
  farms:{from:'farms r',date:'createdAt',conditions:['r."farmSize" IS NULL OR r."farmSize"<=0',blank('r."primaryCrop"'),invalidGeo('r."farmLatitude"','r."farmLongitude"')]},
  agents:{from:'users r LEFT JOIN agents a ON a."userId"=r.id',date:'createdAt',basis:"r.role IN ('agent','field_agent','household_agent','data_correction_agent','survey_agent','agri_business_agent')",conditions:['a.id IS NULL',`(${blank('a."assignedState"')}) AND (${blank('a.state')})`]},
  households:{from:'households r',date:'createdAt',conditions:[blank('r.state'),blank('r."networkType"'),'r."totalHouseholdMembers"<=0',invalidGeo('r.latitude','r.longitude')]},
  businesses:{from:'business_stakeholders r',date:'createdAt',conditions:[blank('r.state'),blank('r."businessType"')]},
  clusters:{from:'clusters r',date:'createdAt',conditions:[blank('r."clusterLeadState"')]},
  certificates:{from:'certificates r',date:'issuedDate',conditions:['r."expiryDate" IS NULL']},
  surveys:{from:'surveys r',date:'createdAt',conditions:['r."publishedAt" IS NULL']},
  responses:{from:'survey_responses r',date:'completedAt',conditions:['r."submittedByUserId" IS NULL']},
  corrections:{from:'data_corrections r',date:'createdAt',conditions:["r.status::text='PENDING' AND r.\"createdAt\" < CURRENT_TIMESTAMP-INTERVAL '7 days'"]},
  communications:{from:'communication_logs r',date:'sentAt',conditions:["LOWER(r.status)='failed'"]},
  outreach:{from:'outreach_plans r',date:'createdAt',conditions:['r."scheduledAt" IS NULL']},
  users:{from:'users r',date:'createdAt',conditions:['r."lastLogin" IS NULL AND r."lastSSOLogin" IS NULL']},
};
async function main(){
  const now=new Date(),filters=DEFAULT_REPORT_FILTERS,period=resolvePeriod(filters,now),user={id:'quality-readonly-check',role:'admin'};
  let checked=0;
  for(const [dataset,spec] of Object.entries(cases)){
    const report=await getDatasetReport(dataset as DatasetId,filters,user,now);
    const expressions=spec.conditions.map((condition,i)=>Prisma.raw(`COALESCE(SUM(CASE WHEN ${condition} THEN 1 ELSE 0 END),0)::bigint AS "q${i}"`));
    const [counts]=await prisma.$queryRaw<Record<string,bigint>[]>(Prisma.sql`SELECT COUNT(*) AS denominator,${Prisma.join(expressions)} FROM ${Prisma.raw(spec.from)} WHERE ${Prisma.raw(spec.basis||'TRUE')} AND ${Prisma.raw(`r."${spec.date}"`)} >= ${period.start} AND ${Prisma.raw(`r."${spec.date}"`)} < ${period.end}`);
    assert.equal(report.checks.length,spec.conditions.length);
    report.checks.forEach((check,i)=>{assert.equal(check.total,Number(counts.denominator),`${dataset}: denominator`);assert.equal(check.affected,Number(counts[`q${i}`]),`${dataset}: ${check.label}`);assert.ok(rateLabel(check.affected,check.total));checked++;});
    console.log(JSON.stringify({dataset,independentQualityChecks:report.checks.length}));
  }
  const fct=await getDatasetReport('farmers',{...filters,state:'FCT'},user,now);
  const alias=await getDatasetReport('farmers',{...filters,state:'FCT - Abuja'},user,now);
  assert.equal(fct.total,alias.total);assert.equal(fct.period,alias.period);
  console.log(JSON.stringify({qualityChecksReconciled:checked,fctAliases:true}));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Quality check failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
