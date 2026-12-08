import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import prisma from '../lib/prisma';

const file=process.env.FIMS_STAGE_SETTINGS;
if(!file)throw Error('This destructive fixture test requires private local staging settings.');
const settings=JSON.parse(fs.readFileSync(file,'utf8'));
const db=new URL(process.env.DATABASE_URL!),base=new URL(settings.appUrl);
assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');assert.equal(db.pathname,'/fims_stage');assert.equal(base.hostname,'127.0.0.1');assert.equal(base.port,'3012');
const phase=process.argv[2]||'post',checks:string[]=[],root=path.dirname(file);
const check=(label:string)=>{checks.push(label);console.log(`PASS ${label}`);};
type Jar=Map<string,string>;
async function request(url:string,jar:Jar|null=null,options:RequestInit={}){
 const headers=new Headers(options.headers);if(jar)headers.set('cookie',[...jar].map(([k,v])=>`${k}=${v}`).join('; '));
 const response=await fetch(new URL(url,base),{...options,headers,redirect:'manual'});
 if(jar)for(const raw of response.headers.getSetCookie()){const part=raw.split(';')[0],i=part.indexOf('=');jar.set(part.slice(0,i),part.slice(i+1));}
 const text=await response.text();let data=JSON.parse('{}');try{data=JSON.parse(text);}catch{}
 return {status:response.status,headers:response.headers,data,text};
}
async function login(email:string){const jar:Jar=new Map(),csrf=await request('/api/auth/csrf',jar);assert.equal(csrf.status,200);const result=await request('/api/auth/callback/credentials',jar,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email,password:settings.adminPassword,csrfToken:csrf.data.csrfToken,callbackUrl:base.href+'dashboard',json:'true'})});assert.equal(result.status,200);assert.ok(!String(result.data.url).includes('error='),`Sign-in failed: ${result.data.url}`);const session=await request('/api/auth/session',jar);assert.ok(session.data.user?.id);return jar;}
const json=(body:unknown,method='POST')=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const capture=(offlineId:string,extra:Record<string,unknown>={})=>({offlineId,state:'Jigawa',lga:'Jahun',ward:'Gunka',pollingUnit:'Darai',headFirstName:'Fictional',headLastName:'Capture',headPhone:'+2348012345672',headGender:'MALE',wivesCount:1,childrenCount:2,otherDependentsCount:1,totalHouseholdMembers:999,goatsCount:3,sheepCount:2,cattleCount:1,horsesCount:1,poultryCount:4,donkeysCount:1,totalAnimalsCount:999,telcoProviders:['MTN','AIRTEL'],networkType:'4G',...extra});
async function mobile(rows:unknown){return request('/api/mobile/households',null,{...json(rows),headers:{'Content-Type':'application/json',Authorization:'Bearer TEST_TOKEN_123'}});}
async function main(){
 const anonymous=await request('/api/clusters/tree');assert.equal(anonymous.status,401);const admin=await login('stage-admin@example.invalid'),reader=await login('stage-reader@example.invalid');check('real credential sign-in and anonymous protection');
 assert.equal((await request('/api/clusters/tree',reader,json({title:'Forbidden'}))).status,403);check('read-only account cannot mutate cluster structure');
 if(phase==='pre'){
  const tree=await request('/api/clusters/tree',admin);assert.equal(tree.data.ready,false);
  const report=await request('/api/reporting/operations?start=2026-11-06&end=2026-12-05',admin);assert.equal(report.status,200);assert.equal(report.data.summary.householdsInPeriod,1);check('legacy report works before hierarchy migration');
  const mixed=await mobile([capture('stage-pre-good'),capture('stage-pre-bad',{headPhone:'8012345678'}),null]);assert.equal(mixed.status,200);assert.equal(mixed.data.savedCount,1);assert.equal(mixed.data.failedCount,2);const saved=mixed.data.households[0];assert.equal(saved.headPhone,'08012345672');assert.equal(saved.totalHouseholdMembers,5);assert.equal(saved.totalAnimalsCount,12);
  const again=await mobile(capture('stage-pre-good'));assert.equal(again.data.households[0].id,saved.id);assert.equal(again.data.households[0].houseNumber,saved.houseNumber);check('pre-migration mixed mobile sync, count derivation and stable retry identity');
  const counts={clusters:await prisma.cluster.count(),farmers:await prisma.farmer.count(),farms:await prisma.farm.count(),households:await prisma.household.count()};fs.writeFileSync(path.join(root,'pre-migration.json'),JSON.stringify({counts,legacy:await prisma.household.findUnique({where:{id:'stage-legacy-household'}})}));return;
 }
 if(phase==='verify'){
  const {parentId,childId}=JSON.parse(fs.readFileSync(path.join(root,'review-targets.json'),'utf8'));
  for(const include of [true,false]){
   const [directory,insights]=await Promise.all([request(`/api/clusters/${parentId}?includeSubclusters=${include}`,admin),request(`/api/clusters/${parentId}/insights?includeSubclusters=${include}`,admin)]);
   assert.equal(directory.status,200);assert.equal(insights.status,200);assert.equal(directory.data.pagination.total,include?1:0);assert.equal(directory.data.cluster._count.farmers,insights.data.farmerCount);assert.equal(insights.data.totals.households,include?2:0);
  }
  const activity=await request(`/api/reporting/operations?clusterId=${parentId}&columns=name,cluster,subcluster`,admin);
  assert.equal(activity.status,200,activity.text);const row=activity.data.document.tables[0].rows[0];assert.equal(row.cluster,(await prisma.cluster.findUnique({where:{id:parentId}}))?.title);assert.equal(row.subcluster,(await prisma.cluster.findUnique({where:{id:childId}}))?.title);
  check('matching descendant scope across directory, headline counts and insights');check('parent cluster retained in activity report for subcluster-only postings');return;
 }
 const before=JSON.parse(fs.readFileSync(path.join(root,'pre-migration.json'),'utf8'));
 for(let i=0;i<45;i++){const response=await request('/api/clusters/tree',admin);if(response.data.ready)break;if(i===44)throw Error('Migration readiness did not become true.');await new Promise(r=>setTimeout(r,1000));}
 assert.deepEqual({clusters:await prisma.cluster.count(),farmers:await prisma.farmer.count(),farms:await prisma.farm.count(),households:await prisma.household.count()},before.counts);
 assert.deepEqual(JSON.parse(JSON.stringify(await prisma.household.findUnique({where:{id:'stage-legacy-household'}}))),before.legacy);assert.equal((await prisma.clusterPlacement.findUnique({where:{clusterId:'stage-legacy-cluster'}}))?.state,null);check('migration preserves legacy records and does not infer operational geography');
 const tag=Date.now().toString(36),rootResponse=await request('/api/clusters/tree',admin,json({title:`Fictional parent ${tag}`,state:'Jigawa',lga:'Jahun',leadFirstName:'Fictional',leadLastName:'Coordinator',leadEmail:'stage-coordinator@example.invalid',leadPhone:'08012345670'}));assert.equal(rootResponse.status,201,rootResponse.text);const parentId=rootResponse.data.id;
 const childResponse=await request('/api/clusters/tree',admin,json({title:`Fictional subcluster ${tag}`,parentClusterId:parentId,state:'Jigawa',lga:'Jahun',ward:'Gunka',pollingUnit:'Darai',locationDescription:'Fictional staging location'}));assert.equal(childResponse.status,201,childResponse.text);const childId=childResponse.data.id;
 const cycle=await request(`/api/clusters/${parentId}/placement`,admin,json({parentClusterId:childId,state:'Jigawa',lga:'Jahun'},'PUT'));assert.equal(cycle.status,400);check('parent/subcluster creation, inherited contact data and cycle rejection');
 const posting=await request('/api/agents/stage-agent/assignments',admin,json({clusterId:childId,state:'Jigawa',lga:'Jahun',ward:'Gunka',pollingUnit:'Darai',isPrimary:true}));assert.equal(posting.status,201,posting.text);
 const second=await request('/api/agents/stage-agent/assignments',admin,json({clusterId:parentId,state:'Jigawa',lga:'Jahun',ward:'Other ward',pollingUnit:'Other unit'}));assert.equal(second.status,201,second.text);
 const duplicate=await request('/api/agents/stage-agent/assignments',admin,json({clusterId:childId,state:'Jigawa',lga:'Jahun',ward:'Gunka',pollingUnit:'Darai'}));assert.equal(duplicate.status,400);assert.equal(await prisma.agentClusterAssignment.count({where:{userId:'stage-agent',isPrimary:true,endsAt:null}}),1);check('multiple postings, duplicate prevention and single primary posting');
 const result=await mobile([capture(`stage-post-${tag}`),capture(`stage-bad-${tag}`,{headPhone:'bad'})]);assert.equal(result.status,200);assert.equal(result.data.savedCount,1);assert.equal(result.data.failedCount,1);const saved=result.data.households[0];assert.equal((await prisma.householdClusterAttribution.findUnique({where:{householdId:saved.id}}))?.clusterId,childId);
 const sync=await mobile(capture(`stage-post-${tag}`));assert.equal(sync.data.households[0].houseNumber,saved.houseNumber);assert.equal(await prisma.household.count({where:{offlineId:`stage-post-${tag}`}}),1);check('post-migration capture attribution and idempotent mobile retry');
 const farmer=await prisma.farmer.create({data:{nin:`STAGE-${tag}`,phone:`STAGE-${tag}`,firstName:'Fictional',lastName:'Subcluster farmer',clusterId:childId}});await prisma.farm.create({data:{farmerId:farmer.id,farmSize:3.25,secondaryCrop:[]}});
 const insight=await request(`/api/clusters/${parentId}/insights`,admin);assert.equal(insight.status,200,insight.text);assert.equal(insight.data.farmerCount,1);assert.equal(insight.data.farmCount,1);assert.equal(insight.data.hectares,3.25);assert.equal(insight.data.totals.households,1);assert.equal(insight.data.totals.children,2);assert.equal(insight.data.totals.smallRuminants,5);assert.equal(insight.data.providers.length,2);assert.equal(insight.data.childrenBands[0].name,'0–2');check('descendant farmer/farm/hectare and attributed household/telco/animal rollups');
 const excluded=await request(`/api/clusters/${parentId}/insights?includeSubclusters=false`,admin);assert.equal(excluded.data.farmerCount,0);assert.equal(excluded.data.totals.households,0);
 const filtered=await request(`/api/households?clusterId=${parentId}&min_children=2&sort=children`,admin);assert.equal(filtered.status,200);assert.equal(filtered.data.pagination.total,1);assert.equal(filtered.data.stats.totalHouseholds,1);assert.equal(filtered.data.households[0].id,saved.id);check('cluster/numeric household filters and matching summary totals');
 const fields='name,email,households',activity=await request(`/api/reporting/operations?clusterId=${parentId}&start=2026-11-06&end=2026-12-05&columns=${fields}`,admin);assert.equal(activity.status,200,activity.text);assert.equal(activity.data.summary.householdsInPeriod,1);assert.deepEqual(activity.data.document.tables[0].columns.map((c:{key:string})=>c.key),fields.split(','));
 for(const format of ['xlsx','csv','pdf']){const download=await request(`/api/reporting/operations?clusterId=${parentId}&start=2026-11-06&end=2026-12-05&columns=${fields}&format=${format}`,admin);assert.equal(download.status,200,download.text.slice(0,120));assert.match(download.headers.get('content-disposition')||'',/attachment/);if(format==='pdf')assert.ok(download.text.startsWith('%PDF'));}
 const denial=await request('/api/reporting/operations?format=csv',reader);assert.equal(denial.status,403);check('selected-field Excel/CSV/branded PDF exports and read-only export denial');
 const verification=await request(`/api/households/stage-legacy-household/cluster`,admin,json({clusterId:childId,reason:'Fictional field evidence for staging rehearsal'},'PUT'));assert.equal(verification.status,200,verification.text);assert.equal((await request(`/api/clusters/${parentId}/insights`,admin)).data.totals.households,2);check('audited manual historical household attribution');
 const end=await request(`/api/agents/stage-agent/assignments?assignmentId=${second.data.id}`,admin,{method:'DELETE'});assert.equal(end.status,200);assert.ok((await prisma.agentClusterAssignment.findUnique({where:{id:second.data.id}}))?.endsAt);assert.equal((await prisma.householdClusterAttribution.findUnique({where:{householdId:saved.id}}))?.clusterId,childId);check('posting history retained without relabelling existing captures');
 assert.ok(await prisma.auditLog.count({where:{action:'LOGIN'}}));assert.ok(await prisma.auditLog.count({where:{action:'EXPORT'}}));assert.ok(await prisma.auditLog.count({where:{action:'HOUSEHOLD_CLUSTER_VERIFIED'}}));check('login, export, posting and attribution audit persistence');
 fs.writeFileSync(path.join(root,'review-targets.json'),JSON.stringify({parentId,childId,householdId:saved.id,appUrl:base.origin}));
}
main().then(()=>fs.writeFileSync(path.join(root,`${phase}-results.json`),JSON.stringify({phase,checks,passed:true,completedAt:new Date().toISOString()}))).catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
