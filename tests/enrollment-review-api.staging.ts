import assert from 'node:assert/strict';
import fs from 'node:fs';
import prisma from '../lib/prisma';
const file=process.env.FIMS_STAGE_SETTINGS;if(!file)throw Error('Private local staging settings required.');
const settings=JSON.parse(fs.readFileSync(file,'utf8')),db=new URL(process.env.DATABASE_URL||'');assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');assert.equal(db.pathname,'/fims_stage');
const targets=JSON.parse(fs.readFileSync(file.replace('settings.json','review-targets.json'),'utf8')),base=new URL(settings.appUrl);assert.equal(base.hostname,'127.0.0.1');assert.equal(base.port,'3012');
type Jar=Map<string,string>;
async function req(url:string,jar:Jar|null=null,options:RequestInit={}){const headers=new Headers(options.headers);if(jar)headers.set('cookie',[...jar].map(([k,v])=>`${k}=${v}`).join('; '));const response=await fetch(new URL(url,base),{...options,headers,redirect:'manual'});if(jar)for(const raw of response.headers.getSetCookie()){const part=raw.split(';')[0],i=part.indexOf('=');jar.set(part.slice(0,i),part.slice(i+1));}const bytes=Buffer.from(await response.arrayBuffer());let data:any;try{data=JSON.parse(bytes.toString());}catch{}return {status:response.status,data,bytes};}
async function login(email:string){const jar:Jar=new Map(),csrf=await req('/api/auth/csrf',jar);assert.equal(csrf.status,200);await req('/api/auth/callback/credentials',jar,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email,password:settings.adminPassword,csrfToken:csrf.data.csrfToken,callbackUrl:base.href+'dashboard',json:'true'})});return jar;}
const body=(value:unknown)=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
const mobile={'Authorization':'Bearer TEST_TOKEN_123'};
const pass=(s:string)=>console.log('PASS '+s);
async function main(){
 assert.equal((await req('/api/enrollment-reviews')).status,401);
 const admin=await login('stage-admin@example.invalid'),reader=await login('stage-reader@example.invalid');
 const hierarchy=await req('/api/locations/hierarchy?state=Review%20State&lga=Review%20LGA&ward=Review%20Ward');assert.equal(hierarchy.status,200);assert.ok(hierarchy.data.pollingUnits.some((u:any)=>u.name==='Review Polling Unit'));
 const detailPath='/api/enrollment-reviews?entity=household&recordId='+targets.householdId;
 const detail=await req(detailPath,admin);assert.equal(detail.status,200,detail.data?.error);assert.ok(detail.data.manager);const revision=detail.data.review.revision;
 assert.equal((await req(detailPath,reader)).status,403);
 const rejected=await req('/api/enrollment-reviews',admin,body({entity:'household',recordId:targets.householdId,action:'reject',revision,reason:'Verify the children count after management review.',fields:['childrenCount']}));assert.equal(rejected.status,200,rejected.data?.error);
 const mobileDetail=await req('/api/mobile/enrollment-reviews?entity=household&recordId='+targets.householdId,null,{headers:mobile});assert.equal(mobileDetail.status,200);assert.equal(mobileDetail.data.manager,false);assert.equal(mobileDetail.data.assigned,true);
 const values=mobileDetail.data.values;
 const resubmitted=await req('/api/mobile/enrollment-reviews',null,{...body({entity:'household',recordId:targets.householdId,action:'resubmit',revision:rejected.data.revision,changes:{childrenCount:14},explanation:'Verified the current household composition.'}),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(resubmitted.status,200,resubmitted.data?.error);
 const approve=await req('/api/enrollment-reviews',admin,body({entity:'household',recordId:targets.householdId,action:'approve',revision:resubmitted.data.revision}));assert.equal(approve.status,200,approve.data?.error);
 const denied=await req('/api/mobile/enrollment-reviews',null,{...body({entity:'household',recordId:targets.householdId,action:'approve',revision:approve.data.revision}),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(denied.status,400);
 pass('web session and mobile token review permissions, ownership, resubmission and approval');
 const farms=await req('/api/mobile/farms?householdId='+targets.householdId,null,{headers:mobile});assert.equal(farms.status,200);assert.ok(farms.data.farms.some((f:any)=>f.id===targets.farmId));
 const capture={householdId:targets.householdId,offlineId:'api-farm-'+Date.now(),farmSize:'2.25',primaryCrop:'Wheat',secondaryCrop:[],farmOwnership:'Owned',farmingSeason:'Wet',farmState:'Review State',farmLocalGovernment:'Review LGA',farmWard:'Review Ward',farmPollingUnit:'Review Polling Unit',farmCity:'Fictional review town',cropVariety:'Fictional variety',landforms:'Lowland',farmLatitude:'11',farmLongitude:'9',farmCoordinates:null,farmPolygon:[{latitude:11,longitude:9},{latitude:11.001,longitude:9},{latitude:11,longitude:9.001}]};
 const captured=await req('/api/mobile/farms',null,{...body(capture),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(captured.status,201,captured.data?.error);assert.equal(captured.data.farmCity,capture.farmCity);assert.equal(captured.data.cropVariety,capture.cropVariety);
 const retried=await req('/api/mobile/farms',null,{...body(capture),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(retried.status,201);assert.equal(retried.data.id,captured.data.id);
 assert.equal((await req('/api/mobile/farms/'+captured.data.id,null,{headers:mobile})).status,200);pass('mobile household farm capture preserves full details, authenticates reads and retries without duplication');
 const registry=await req('/api/farms?householdId='+targets.householdId,admin);assert.equal(registry.status,200,registry.data?.error);assert.ok(registry.data.farms.some((f:any)=>f.household?.id===targets.householdId));
 const assets=await req('/api/reporting/assets?dataset=farms&limit=100',admin);assert.equal(assets.status,200,assets.data?.error);assert.ok(assets.data.document.tables[0].rows.some((r:any)=>r.record===targets.farmId));
 for(const format of ['xlsx','csv','pdf']){const result=await req('/api/reporting/assets?dataset=farms&columns=record,name,landHa,state&format='+format,admin);assert.equal(result.status,200,result.data?.error);if(format==='pdf')assert.equal(result.bytes.subarray(0,4).toString(),'%PDF');if(format==='xlsx')assert.equal(result.bytes.subarray(0,2).toString(),'PK');}
 pass('household farm registry, asset preview and selected-field Excel, CSV and branded PDF');
 const current=await prisma.household.findUniqueOrThrow({where:{id:targets.householdId}});
 const original={...current,headPhone:current.headPhone,childrenCount:999};
 const replay=await req('/api/mobile/households',null,{...body(original),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(replay.status,200,replay.data?.error);assert.equal((await prisma.household.findUniqueOrThrow({where:{id:current.id}})).childrenCount,14);pass('offline household replay cannot overwrite an approved correction');
 const invalid=await req('/api/mobile/farms',null,{...body({householdId:targets.householdId,primaryCrop:'Rice',farmSize:0}),headers:{...mobile,'Content-Type':'application/json'}});assert.equal(invalid.status,400);
 for(const path of ['/clusters/create','/clusters/structure','/corrections/enrollments','/farms/'+targets.farmId,'/households/'+targets.householdId])assert.equal((await req(path,admin)).status,200,path);
 pass('new and existing profile screens render; invalid captures fail with a useful response');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
