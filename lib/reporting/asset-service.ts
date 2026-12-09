import {householdClusterWhere} from '../household-program';
import prisma from '../prisma';
import { Prisma } from '@prisma/client';
import { householdOperationalFilters } from '../operational-registry';
import { clusterScope } from '../cluster-hierarchy';
import { AGENT_ROLES } from './catalog';
import { reportInstant,ReportInputError } from './periods';
import { ASSET_UNITS,activePrices,valueAssets,type AssetUnit } from './asset-values';
import type { ExportDocument,ExportColumn,ExportValue } from './export-model';
export async function priceProfiles(){const [r]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public.asset_price_profiles') IS NOT NULL AS ready`;return {ready:r.ready,profiles:r.ready?await prisma.assetPriceProfile.findMany({orderBy:{updatedAt:'desc'}}):[]};}
export async function assetReport(params:URLSearchParams,user:{id:string;role:string}){
 const cutoff=reportInstant(params.get('asOf')),dataset=params.get('dataset')||'households';
 if(!['households','farms'].includes(dataset))throw new ReportInputError('Choose households or farmland.');
 const scoped=AGENT_ROLES.includes(user.role.toLowerCase()),config=await priceProfiles(),profile=config.profiles.find(p=>p.id===params.get('profileId'))||null;
 if(params.get('profileId')&&!profile)throw new ReportInputError('This price profile is unavailable.');
 if(profile&&profile.createdAt>cutoff)throw new ReportInputError('This profile was created after the requested snapshot. Refresh the report.');
 const prices=activePrices(profile,cutoff),base={createdAt:{lt:cutoff},...(scoped?{agentId:user.id}:{})},state=params.get('state')?.trim();
 let rows:Record<string,ExportValue>[],columns:ExportColumn[];
 if(dataset==='households'){
   const where:Prisma.HouseholdWhereInput={...base,...(params.get('householdId')?{id:params.get('householdId')!}:{}),...(state?{state:{equals:state,mode:'insensitive'}}:{})};
   for(const key of ['lga','ward'] as const)if(params.get(key))where[key]={contains:params.get(key)!.trim(),mode:'insensitive'};
   await householdOperationalFilters(params,where);
   const data=await prisma.household.findMany({where,take:100001,orderBy:{id:'asc'},select:{id:true,houseNumber:true,headFirstName:true,headLastName:true,state:true,lga:true,childrenCount:true,wivesCount:true,totalHouseholdMembers:true,cattleCount:true,horsesCount:true,sheepCount:true,goatsCount:true,poultryCount:true,donkeysCount:true,otherAnimalsCount:true}});
   if(data.length>100000)throw new ReportInputError('Refine the asset report below 100,000 records.');
   rows=data.map(h=>{const q=Object.fromEntries(Object.keys(ASSET_UNITS).filter(k=>k!=='landHa').map(k=>[k,h[k as keyof typeof h]])) as Record<AssetUnit,number>;return {id:h.id,record:h.houseNumber,name:`${h.headFirstName} ${h.headLastName}`,state:h.state,lga:h.lga,members:h.totalHouseholdMembers,children:h.childrenCount,wives:h.wivesCount,...q,...valueAssets(q,prices)};});
   columns=[{key:'record',label:'Household number'},{key:'name',label:'Household head'},...(['members','children','wives'] as const).map(key=>({key,label:key,kind:'number' as const})),...Object.entries(ASSET_UNITS).filter(([k])=>k!=='landHa').map(([key,label])=>({key,label:label.split(' · ')[0],kind:'number' as const}))];
 }else{
   const scope=params.get('clusterId')?await clusterScope(params.get('clusterId')!):null;
   const where:Prisma.FarmWhereInput={createdAt:{lt:cutoff},...(state?{farmState:{equals:state,mode:'insensitive'}}:{}),...(scoped?{OR:[{capturedById:user.id},{capturedById:null,farmer:{agentId:user.id}},{capturedById:null,farmerId:null,household:{agentId:user.id}}]}:{}),...(scope?{AND:[{OR:[{farmer:{clusterId:{in:params.get('includeSubclusters')==='false'?[params.get('clusterId')!]:scope.ids}}},{household:await householdClusterWhere(params.get('includeSubclusters')==='false'?[params.get('clusterId')!]:scope.ids,scope.ready)}]}]}:{})};
   const data=await prisma.farm.findMany({where,take:100001,orderBy:{id:'asc'},select:{id:true,farmSize:true,farmState:true,farmLocalGovernment:true,soilFertility:true,soilType:true,soilPH:true,primaryCrop:true,household:{select:{headFirstName:true,headLastName:true}},farmer:{select:{firstName:true,lastName:true}}}});
   if(data.length>100000)throw new ReportInputError('Refine the asset report below 100,000 records.');
   rows=data.map(f=>({id:f.id,record:f.id,name:f.farmer?`${f.farmer.firstName} ${f.farmer.lastName}`:`${f.household?.headFirstName||""} ${f.household?.headLastName||""}`,state:f.farmState,lga:f.farmLocalGovernment,landHa:f.farmSize,crop:f.primaryCrop,soilFertility:f.soilFertility,soilType:f.soilType,soilPH:f.soilPH,...valueAssets({landHa:f.farmSize&&f.farmSize>0?f.farmSize:null},prices)}));
   columns=[{key:'record',label:'Farm ID'},{key:'name',label:'Farm owner'},{key:'landHa',label:'Recorded hectares',kind:'number'},{key:'crop',label:'Crop'},{key:'soilFertility',label:'Recorded fertility'},{key:'soilType',label:'Soil type'},{key:'soilPH',label:'Soil pH',kind:'number'}];
 }
 columns=[...columns,{key:'state',label:'State'},{key:'lga',label:'LGA'},{key:'status',label:'Valuation status'},{key:'estimatedValue',label:'Complete estimate (NGN)',kind:'number'},{key:'pricedSubtotal',label:'Priced portion (NGN)',kind:'number'},{key:'missingPriceCategories',label:'Unpriced categories',kind:'number'},{key:'invalidQuantities',label:'Quantities for review',kind:'number'}];
 const summary={records:rows.length,fullyPriced:rows.filter(r=>r.status==='Priced'||r.status==='No recorded assets').length,unpriced:rows.filter(r=>r.status==='Unpriced').length,review:rows.filter(r=>r.status==='Review quantities').length,pricedSubtotal:!prices?null:Math.round(rows.reduce((n,r)=>n+Number(r.pricedSubtotal),0)*100)/100};
 if(params.get('columns')){const selected=params.get('columns')!.split(',');if(!selected.length||new Set(selected).size!==selected.length||selected.some(k=>!columns.some(c=>c.key===k)))throw new ReportInputError('Select valid, distinct asset fields.');columns=selected.map(k=>columns.find(c=>c.key===k)!);}
 rows=rows.map(r=>Object.fromEntries(columns.map(c=>[c.key,r[c.key]??null])));
 const document:ExportDocument={title:dataset==='households'?'Household livestock asset review':'Farmland asset & fertility review',generatedAt:cutoff.toISOString(),scope:[`Dataset: ${dataset}`,`State: ${state||'All'}`,`Cluster: ${params.get('clusterId')||'All'}`,`Price profile: ${profile?`${profile.name} · ${profile.id} · ${prices?'Approved and effective':'Unapproved or outside effective dates'}`:'None selected; values unpriced'}`],tables:[{title:'Asset records',columns,rows,notes:['Indicative asset estimates use recorded quantities and explicitly approved NGN unit prices. An unpriced category makes the complete estimate blank; the priced portion is shown separately. No market prices are prefilled.','Households and farmland are separate asset datasets. An explicit household farm link identifies ownership; never add two reports together without checking shared farm IDs. Soil fertility is a recorded field, not a current laboratory assessment.','This review supports human assessment. No credit eligibility, repayment capacity or lending limit is inferred from asset counts.',...(profile?[`Price source/authority: ${profile.source}; effective ${profile.effectiveFrom.toISOString()} through ${profile.effectiveUntil?.toISOString()||'no end date'}. Profile updated ${profile.updatedAt.toISOString()}.`]:[])]}]};
 return {document,summary,ready:config.ready};
}
