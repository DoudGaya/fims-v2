import bcrypt from 'bcryptjs';
import { prepareNamedAccess } from '../lib/deployment-access';
import { getUserPermissions } from '../lib/permissions';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import prisma from '../lib/prisma';
const file=process.env.FIMS_STAGE_SETTINGS;if(!file)throw Error('Private staging settings required.');
const settings=JSON.parse(fs.readFileSync(file,'utf8')),db=new URL(process.env.DATABASE_URL!),base=new URL(settings.appUrl),phase=process.argv[2]||'post',checks:string[]=[];
assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');assert.equal(db.pathname,'/fims_stage');assert.equal(base.port,'3012');
type Jar=Map<string,string>;
async function req(url:string,jar:Jar|null=null,options:RequestInit={}){const headers=new Headers(options.headers);if(jar)headers.set('cookie',[...jar].map(([k,v])=>`${k}=${v}`).join('; '));const r=await fetch(new URL(url,base),{...options,headers,redirect:'manual'});if(jar)for(const raw of r.headers.getSetCookie()){const part=raw.split(';')[0],i=part.indexOf('=');jar.set(part.slice(0,i),part.slice(i+1));}const bytes=await r.arrayBuffer(),text=Buffer.from(bytes).toString();let data:any={};try{data=JSON.parse(text);}catch{}return {status:r.status,data,text,bytes};}
const json=(data:unknown,method='POST')=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
async function login(email:string,password=settings.adminPassword){const jar:Jar=new Map(),csrf=await req('/api/auth/csrf',jar);const r=await req('/api/auth/callback/credentials',jar,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email,password,csrfToken:csrf.data.csrfToken,callbackUrl:base.href+'dashboard',json:'true'})});return {jar,response:r};}
const pass=(s:string)=>{checks.push(s);console.log('PASS '+s);};
async function main(){
 const {jar:admin,response}=await login('stage-admin@example.invalid');assert.ok(!response.data.url?.includes('error='));const {jar:reader}=await login('stage-reader@example.invalid');
 let fundco=await prisma.cluster.findFirst({where:{title:'FundCo Ltd (Jigawa)'}});
 if(!fundco)fundco=await prisma.cluster.create({data:{id:'stage-fundco',title:'FundCo Ltd (Jigawa)',clusterLeadFirstName:'Fictional',clusterLeadLastName:'Coordinator',clusterLeadEmail:'programme@example.invalid',clusterLeadPhone:'08012345670'}});
 if(phase==='pre'){
   const legacy=await prisma.household.findUniqueOrThrow({where:{id:'stage-legacy-household'}}),{id,houseNumber,offlineId,...data}=legacy;
   await prisma.household.upsert({where:{id:'stage-programme-legacy'},create:{...data,id:'stage-programme-legacy',houseNumber:'STAGE-PROGRAMME-LEGACY',offlineId:'stage-programme-legacy',agentId:'stage-agent',goatsCount:3,totalAnimalsCount:3},update:{}});
 }
 const explicitOther=await prisma.householdClusterAttribution.count({where:{clusterId:{not:fundco.id}}}),expected=await prisma.household.count({where:{agentId:{not:null},OR:[{clusterAttribution:null},{clusterAttribution:{clusterId:fundco.id}}]}});
 const cluster=await req(`/api/clusters?search=FundCo`,admin);assert.equal(cluster.status,200,cluster.text);assert.equal(cluster.data.clusters[0]._count.households,expected);assert.equal(cluster.data.clusters[0]._count.farmers,0);
 const detail=await req(`/api/clusters/${fundco.id}`,admin);assert.equal(detail.status,200,detail.text);assert.equal(detail.data.cluster._count.households,expected);
 const insight=await req(`/api/clusters/${fundco.id}/insights`,admin);assert.equal(insight.status,200,insight.text);assert.equal(insight.data.totals.households,expected);
 const list=await req(`/api/households?clusterId=${fundco.id}`,admin);assert.equal(list.status,200,list.text);assert.equal(list.data.pagination.total,expected);assert.equal(list.data.stats.totalHouseholds,expected);pass('FundCo list, insights and filtered household totals match without overwriting other clusters');
 const search=await req(`/api/households?clusterId=${fundco.id}&search=STAGE-PROGRAMME-LEGACY`,admin);assert.equal(search.data.pagination.total,1);pass('programme scope preserves household search predicates');
 for(const measure of ['households','farmers','farms']){
   const r=await req(`/api/reporting/operations?measure=${measure}&start=2026-11-06&end=2026-12-08&shape=matrix`,admin);assert.equal(r.status,200,r.text);const rows=r.data.document.tables[0].rows,days=r.data.document.tables[0].columns.filter((c:any)=>/^\d{4}-\d{2}-\d{2}$/.test(c.key));
   const count=rows.reduce((n:number,row:any)=>n+row.households,0),matrix=rows.reduce((n:number,row:any)=>n+days.reduce((s:number,c:any)=>s+row[c.key],0),0);assert.equal(count,matrix);assert.ok(r.data.document.tables[0].columns.some((c:any)=>c.key==='households'&&c.label.includes(measure==='farmers'?'Farmers':measure==='farms'?'Farms':'Households')));
 }pass('daily matrices reconcile for households, farmer enrolments and farm captures');
 const unpriced=await req('/api/reporting/assets?householdId=stage-programme-legacy',admin);assert.equal(unpriced.status,200,unpriced.text);assert.equal(unpriced.data.document.tables[0].rows[0].estimatedValue,null);assert.equal(unpriced.data.document.tables[0].rows[0].status,'Unpriced');pass('no invented values before approved prices');
 const failed=await login('stage-admin@example.invalid','definitely-wrong-password');assert.match(failed.response.data.url,/error=/);assert.ok(await prisma.auditLog.findFirst({where:{action:'LOGIN_FAILED',userId:'stage-admin'}}));pass('failed credential attempt audited with safe identity fingerprint');
 if(phase==='post'){
   assert.equal((await prisma.householdClusterAttribution.findUniqueOrThrow({where:{householdId:'stage-programme-legacy'}})).clusterId,fundco.id);
   assert.equal(await prisma.householdClusterAttribution.count({where:{clusterId:{not:fundco.id}}}),explicitOther);
   const allPrices={cattleCount:1000,horsesCount:1000,sheepCount:1000,goatsCount:1250.25,poultryCount:1000,donkeysCount:1000,otherAnimalsCount:1000,landHa:2000};
   const payload={name:'Fictional staging rates',source:'Fictional rates for automated staging checks only',effectiveFrom:'2026-01-01',effectiveUntil:null,approved:true,prices:allPrices};
   assert.equal((await req('/api/reporting/prices',reader,json(payload))).status,403);
   const saved=await req('/api/reporting/prices',admin,json(payload));assert.equal(saved.status,201,saved.text);const profileId=saved.data.id;
   const priced=await req(`/api/reporting/assets?householdId=stage-programme-legacy&profileId=${profileId}`,admin);assert.equal(priced.status,200,priced.text);const row=priced.data.document.tables[0].rows[0];assert.equal(row.status,'Priced');assert.equal(row.estimatedValue,row.pricedSubtotal);
   for(const format of ['xlsx','csv','pdf']){const r=await req(`/api/reporting/assets?householdId=stage-programme-legacy&profileId=${profileId}&asOf=${priced.data.document.generatedAt}&columns=record,status,estimatedValue&format=${format}`,admin);assert.equal(r.status,200,r.text.slice(0,200));if(format==='csv')assert.ok(r.text.includes(String(row.estimatedValue)));if(format==='pdf')assert.ok(r.text.startsWith('%PDF'));}
   const denied=await req('/api/reporting/assets?format=csv',reader);assert.equal(denied.status,403);pass('approved price arithmetic, selected-field Excel/CSV/PDF and export denial');
   const draft=await req('/api/reporting/prices',admin,json({...payload,name:'Unapproved draft',approved:false}));const draftReport=await req(`/api/reporting/assets?householdId=stage-programme-legacy&profileId=${draft.data.id}`,admin);assert.equal(draftReport.data.document.tables[0].rows[0].estimatedValue,null);pass('unapproved profiles remain unpriced');
   const original=await prisma.household.findUniqueOrThrow({where:{id:'stage-programme-legacy'}});
   const capture={...original,id:undefined,houseNumber:undefined,offlineId:`stage-fundco-new-${Date.now()}`,headPhone:'08012345671',telcoProviders:['Airtel','airtel'],networkType:null,createdAt:undefined,updatedAt:undefined};
   const mobile=await req('/api/mobile/households',null,{...json(capture),headers:{'Content-Type':'application/json',Authorization:'Bearer TEST_TOKEN_123'}});assert.equal(mobile.status,200,mobile.text);assert.equal(mobile.data.savedCount,1,mobile.text);assert.deepEqual(mobile.data.households[0].telcoProviders,['AIRTEL']);assert.equal(mobile.data.households[0].networkType,null);const h=mobile.data.households[0],attribution=await prisma.householdClusterAttribution.findUniqueOrThrow({where:{householdId:h.id}});assert.equal(attribution.clusterId,fundco.id);
   const repeat=await req('/api/mobile/households',null,{...json(capture),headers:{'Content-Type':'application/json',Authorization:'Bearer TEST_TOKEN_123'}});assert.equal(repeat.data.households[0].houseNumber,h.houseNumber);assert.equal(await prisma.household.count({where:{offlineId:capture.offlineId}}),1);pass('future mobile capture defaults to FundCo, preserves existing identity and other cluster history');
   await prisma.household.update({where:{id:h.id},data:{telcoProviders:['Airtel']}});
   const legacyProvider=await req(`/api/households?clusterId=${fundco.id}&telco=AIRTEL`,admin);assert.equal(legacyProvider.status,200,legacyProvider.text);assert.ok(legacyProvider.data.households.some((r:any)=>r.id===h.id));
   const providerReport=await req(`/api/reporting/operations?clusterId=${fundco.id}&telco=AIRTEL&start=2026-11-06&end=2026-12-08`,admin);assert.equal(providerReport.status,200,providerReport.text);assert.equal(providerReport.data.summary.matchingHouseholds,legacyProvider.data.pagination.total);pass('unknown network stays unrecorded; provider normalization and legacy-case filters agree');
   await prisma.user.update({where:{id:'stage-agent'},data:{isActive:false}});
   try{assert.equal((await req('/api/mobile/households',null,{...json(capture),headers:{'Content-Type':'application/json',Authorization:'Bearer TEST_TOKEN_123'}})).status,403);}finally{await prisma.user.update({where:{id:'stage-agent'},data:{isActive:true}});}
   pass('mobile identity cache does not preserve deactivated account access');
   const postingUser=await prisma.user.upsert({where:{id:'stage-posting-import'},create:{id:'stage-posting-import',email:'posting-import@example.invalid',role:'household_agent',firstName:'Fictional',lastName:'Posted',phoneNumber:'08022223333'},update:{}});
   const importBody={clusterId:fundco.id,state:'Jigawa',preview:true,postings:[{name:'Fictional Posted',phone:'08022223333',lga:'Jahun',village:'Fictional village',sourceSheet:'Fictional list',sourceRow:1},{name:'Unknown Fictitious',phone:'08022224444',lga:'Jahun',village:'Fictional village',sourceSheet:'Fictional list',sourceRow:2}]};
   const preview=await req('/api/agents/postings/import',admin,json(importBody));assert.equal(preview.status,200,preview.text);assert.equal(preview.data.confirmed,1);assert.equal(preview.data.needsIdentityReview.length,1);
   const applied=await req('/api/agents/postings/import',admin,json({...importBody,preview:false}));assert.equal(applied.status,200,applied.text);
   const again=await req('/api/agents/postings/import',admin,json({...importBody,preview:false}));assert.equal(again.data.created,0);assert.equal(again.data.alreadyAssigned,1);assert.equal(await prisma.agentClusterAssignment.count({where:{userId:postingUser.id,clusterId:fundco.id}}),1);pass('posting import applies unique phone matches, excludes unresolved identities and is idempotent');
   assert.equal((await req('/api/public/agents/stage-agent')).status,403);
   const link=await req('/api/agents/stage-agent/update-link',admin,{method:'POST'});assert.equal(link.status,200,link.text);const token=new URL(link.data.url).searchParams.get('token')!;
   const secure=await req('/api/public/agents/stage-agent',null,{headers:{'x-profile-token':token}});assert.equal(secure.status,200,secure.text);
   assert.equal((await req('/api/public/agents/other-agent',null,{headers:{'x-profile-token':token}})).status,403);
   assert.equal((await req('/api/public/agents/stage-agent',null,{...json({phone:'8012345678'},'PATCH'),headers:{'Content-Type':'application/json','x-profile-token':token}})).status,400);pass('profile links require an unexpired agent-specific capability and reject incomplete phones');
   const hash=await bcrypt.hash(settings.adminPassword,4),reporter={id:'stage-rislan',email:'stage-rislan@example.invalid'},operator={id:'stage-gafar',email:'stage-gafar@example.invalid'};
   await prisma.user.upsert({where:{id:reporter.id},create:{...reporter,password:hash,role:'agent',isActive:true},update:{password:hash}});
   await prisma.user.upsert({where:{id:operator.id},create:{...operator,password:hash,role:'admin',isActive:true},update:{password:hash,role:'admin'}});
   const {jar:oldAdmin}=await login(operator.email);await prisma.$transaction(tx=>prepareNamedAccess(tx,reporter,operator,'stage-admin'));
   const oldSession=await req('/api/auth/session',oldAdmin);assert.equal(oldSession.data.user.role,'operations_reviewer');assert.ok(!oldSession.data.user.permissions.some((p:string)=>p.endsWith('.export')||p.startsWith('system.')||p.startsWith('roles.')||p.startsWith('users.')));
   assert.equal((await req('/api/reporting/operations?format=csv',oldAdmin)).status,403);
   const reportingLogin=await login(reporter.email);assert.ok(!reportingLogin.response.data.url.includes('error='));const reportingSession=await req('/api/auth/session',reportingLogin.jar);assert.equal(reportingSession.data.user.role,'report_analyst');assert.equal((await prisma.user.findUniqueOrThrow({where:{id:reporter.id}})).role,'agent');
   const broad=await req('/api/reporting/operations',reportingLogin.jar);assert.equal(broad.status,200,broad.text);assert.ok(broad.data.summary.sourceHouseholds>0);assert.equal((await req('/api/reporting/operations?columns=name,email,households&format=csv',reportingLogin.jar)).status,200);pass('reporter has global web reports/export while keeping mobile role; operator loses admin/export including old JWT');
   assert.ok(await prisma.auditLog.findFirst({where:{action:'API_MUTATION',userId:'stage-agent'}}));assert.ok(await prisma.auditLog.findFirst({where:{action:'API_MUTATION',userId:'stage-admin'}}));assert.ok(await prisma.auditLog.findFirst({where:{action:'ASSET_PRICE_PROFILE_CREATED'}}));pass('mobile and web mutation actor attribution and price-profile audit');
 }
}
main().then(()=>fs.writeFileSync(path.join(path.dirname(file),`dec8-${phase}-results.json`),JSON.stringify({passed:true,checks,completedAt:new Date().toISOString()}))).catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
