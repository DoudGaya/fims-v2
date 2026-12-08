import { normalizeNigerianPhone } from '../phoneValidation';

export const ANIMAL_FIELDS=['cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount'] as const;
export type CapturedHousehold={id:string;houseNumber:string;agentId:string|null;createdAt:string|Date;syncedAt?:string|Date|null;state:string;lga:string;ward:string;pollingUnit:string;headFirstName:string;headMiddleName?:string|null;headLastName:string;headPhone:string;headPhoneVerified?:boolean;wivesCount:number;childrenCount:number;otherDependentsCount:number;totalHouseholdMembers:number;hasLivestock:boolean;totalAnimalsCount:number;telcoProviders:string[];networkType:string|null;[key:string]:unknown};
export type ActivityAgent={id:string;email?:string|null;firstName?:string|null;lastName?:string|null;displayName?:string|null;phoneNumber?:string|null;role:string;agent?:{firstName?:string;lastName?:string;phone?:string;alternativePhone?:string|null;assignedState?:string|null;assignedLGA?:string|null;assignedWards?:string[];state?:string|null;localGovernment?:string|null;ward?:string|null;pollingUnit?:string|null;address?:string|null}|null};
export type Posting={sourceSheet:string;sourceRow:number;name:string;phone:string;lga:string;village:string;section?:string};
export const agentName=(agent:ActivityAgent)=>[agent.firstName,agent.lastName].filter(Boolean).join(' ').trim()||agent.displayName||'Name not recorded';
export const locationKey=(value:unknown)=>String(value||'').trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
const personKey=(value:unknown)=>locationKey(value).split(' ').filter(Boolean).sort().join(' ');
export const lagosDay=(value:string|Date)=>new Date(new Date(value).getTime()+3600000).toISOString().slice(0,10);
export function periodDays(start:string,end:string){const days:string[]=[];for(let d=new Date(`${start}T00:00:00Z`);d.toISOString().slice(0,10)<=end;d=new Date(d.getTime()+86400000)){if(days.length>=366)throw Error('Choose an activity period of one year or less.');days.push(d.toISOString().slice(0,10));}return days;}
function phoneKey(value:string|null|undefined){const n=normalizeNigerianPhone(value);return n.validFormat?n.local:null;}
export function reconcilePostings(agents:ActivityAgent[],postings:Posting[]){
  return postings.map(posting=>{
    const phone=phoneKey(posting.phone),name=personKey(posting.name);
    const phoneMatches=phone?agents.filter(a=>[a.phoneNumber,a.agent?.phone,a.agent?.alternativePhone].some(v=>phoneKey(v)===phone)):[];
    const nameMatches=agents.filter(a=>[agentName(a),[a.agent?.firstName,a.agent?.lastName].filter(Boolean).join(' ')].some(v=>personKey(v)===name));
    let match:ActivityAgent|undefined,status:string;
    if(phoneMatches.length===1&&(!nameMatches.length||nameMatches.some(a=>a.id===phoneMatches[0].id))){match=phoneMatches[0];status=personKey(agentName(match))===name?'Phone and name match':'Phone match; name differs';}
    else if(phoneMatches.length>1||phoneMatches.length===1&&nameMatches.length>0){status='Conflicting or duplicate identity matches';}
    else if(nameMatches.length===1){match=nameMatches[0];status='Name match only; verify phone before assignment';}
    else status=nameMatches.length?'Multiple name matches; verify identity':'No matching FIMS account';
    return {...posting,matchedAgentId:match?.id||null,matchedName:match?agentName(match):null,matchedPhone:match?.phoneNumber||match?.agent?.phone||null,status,confirmed:status.startsWith('Phone')};
  });
}
export function livestockGroups(h:CapturedHousehold){
  const count=(field:string)=>Number(h[field]||0);
  return {smallRuminants:count('sheepCount')+count('goatsCount'),largeRuminants:count('cattleCount'),equines:count('horsesCount')+count('donkeysCount'),birds:count('poultryCount'),otherAnimals:count('otherAnimalsCount'),computedAnimals:ANIMAL_FIELDS.reduce((sum,field)=>sum+count(field),0),computedMembers:1+h.wivesCount+h.childrenCount+h.otherDependentsCount};
}
export function phoneExceptions(households:CapturedHousehold[]){
  const groups=new Map<string,CapturedHousehold[]>();
  for(const h of households){const normalized=normalizeNigerianPhone(h.headPhone),digits=h.headPhone.replace(/\D/g,'');const key=normalized.validFormat?normalized.local!:digits?`Unparseable:${digits}`:'';if(key)groups.set(key,[...(groups.get(key)||[]),h]);}
  return households.flatMap(h=>{
    const n=normalizeNigerianPhone(h.headPhone),digits=h.headPhone.replace(/\D/g,''),key=n.validFormat?n.local!:digits?`Unparseable:${digits}`:'';
    const duplicates=key?groups.get(key)||[]:[];const reasons:string[]=[];
    if(!n.validFormat)reasons.push('Invalid Nigerian mobile format');
    else if(!/^0[789][01]\d{8}$/.test(h.headPhone))reasons.push('Not stored as an 11-digit local mobile number');
    if(duplicates.length>1)reasons.push('Phone shared by multiple household records');
    if(!reasons.length)return [];
    return [{household:h,reasons,normalizedPhone:n.validFormat?n.local:null,duplicateCount:duplicates.length,duplicateHouseholdIds:duplicates.map(v=>v.id)}];
  });
}
function percentile(values:number[],p:number){if(!values.length)return 0;const sorted=[...values].sort((a,b)=>a-b),i=(sorted.length-1)*p,lower=Math.floor(i);return sorted[lower]+(sorted[Math.ceil(i)]-sorted[lower])*(i-lower);}
function outerFence(values:number[],floor:number){const usable=values.filter(v=>v>0&&Number.isFinite(v));return Math.ceil(Math.max(floor,percentile(usable,.75)+3*(percentile(usable,.75)-percentile(usable,.25))));}
export function reviewThresholds(households:CapturedHousehold[]){return {children:outerFence(households.map(h=>h.childrenCount),20),wives:outerFence(households.map(h=>h.wivesCount),4),otherDependents:outerFence(households.map(h=>h.otherDependentsCount),15),cattle:outerFence(households.map(h=>Number(h.cattleCount)),50),horses:outerFence(households.map(h=>Number(h.horsesCount)),10),smallRuminants:outerFence(households.map(h=>livestockGroups(h).smallRuminants),100),birds:outerFence(households.map(h=>Number(h.poultryCount)),500),totalAnimals:outerFence(households.map(h=>livestockGroups(h).computedAnimals),150)};}
export type ReviewThresholds=ReturnType<typeof reviewThresholds>;
export function householdExceptions(households:CapturedHousehold[],thresholds=reviewThresholds(households)){
  return households.flatMap(h=>{const g=livestockGroups(h),reasons:string[]=[];
    for(const [field,limit,label] of [['childrenCount',thresholds.children,'Children'],['wivesCount',thresholds.wives,'Wives'],['otherDependentsCount',thresholds.otherDependents,'Other dependants'],['cattleCount',thresholds.cattle,'Cattle'],['horsesCount',thresholds.horses,'Horses'],['poultryCount',thresholds.birds,'Birds']] as const)if(Number(h[field])>limit)reasons.push(`${label} above review threshold (${limit})`);
    if(g.smallRuminants>thresholds.smallRuminants)reasons.push(`Small ruminants above review threshold (${thresholds.smallRuminants})`);
    if(g.computedAnimals>thresholds.totalAnimals)reasons.push(`Animal count above review threshold (${thresholds.totalAnimals})`);
    if(g.computedMembers!==h.totalHouseholdMembers)reasons.push('Stored household members differ from head + wives + children + other dependants');
    if(g.computedAnimals!==h.totalAnimalsCount)reasons.push('Stored animal total differs from species counts');
    if(g.computedAnimals>0&&!h.hasLivestock)reasons.push('Animals recorded while livestock flag is off');
    if([...ANIMAL_FIELDS,'wivesCount','childrenCount','otherDependentsCount','totalHouseholdMembers'].some(field=>!Number.isInteger(Number(h[field]))||Number(h[field])<0))reasons.push('Negative or non-integer count');
    return reasons.length?[{household:h,reasons,...g}]:[];
  });
}
export function buildActivity(agents:ActivityAgent[],households:CapturedHousehold[],postings:Posting[],start:string,end:string,zeroActivityRole='household_agent'){
  const days=periodDays(start,end),postingMatches=reconcilePostings(agents,postings),rows=households.filter(h=>{const day=lagosDay(h.createdAt);return day>=start&&day<=end;});
  const ids=new Set([...agents.filter(a=>a.role===zeroActivityRole).map(a=>a.id),...households.map(h=>h.agentId).filter((id):id is string=>!!id),...postingMatches.map(p=>p.matchedAgentId).filter((id):id is string=>!!id)]);
  const daily=new Map<string,{agentId:string;day:string;lga:string;ward:string;pollingUnit:string;households:number;members:number}>();
  for(const h of rows){const id=h.agentId||'UNATTRIBUTED',day=lagosDay(h.createdAt),key=JSON.stringify([id,day,locationKey(h.lga),locationKey(h.ward),locationKey(h.pollingUnit)]);const value=daily.get(key)||{agentId:id,day,lga:h.lga,ward:h.ward,pollingUnit:h.pollingUnit,households:0,members:0};value.households++;value.members+=h.totalHouseholdMembers;daily.set(key,value);}
  const summaries=[...ids].map(id=>{const agent=agents.find(a=>a.id===id);if(!agent)return null;const records=rows.filter(h=>h.agentId===id),posted=postingMatches.filter(p=>p.matchedAgentId===id),confirmed=posted.filter(p=>p.confirmed),counts=Object.fromEntries(days.map(day=>[day,0]));records.forEach(h=>counts[lagosDay(h.createdAt)]++);const unique=(values:string[])=>[...new Set(values.filter(Boolean).map(locationKey))].sort().join('; ');
    const lgas=unique(records.map(h=>h.lga)),wards=unique(records.map(h=>h.ward)),pollingUnits=unique(records.map(h=>h.pollingUnit));
    const postingStatus=!posted.length?'No supplied posting for this agent':!confirmed.length?'Identity needs review':!records.length?'No household captures in period':records.some(h=>!confirmed.some(p=>locationKey(p.lga)===locationKey(h.lga)))?'Captured outside posted LGA':records.some(h=>!confirmed.some(p=>locationKey(p.lga)===locationKey(h.lga)&&[h.ward,h.pollingUnit,h.address||''].some(value=>locationKey(value).includes(locationKey(p.village)))))?'LGA matches; village needs review':'Recorded locations match posting';
    const cluster=agent.agent?.address?.match(/(?:^|\n)Cluster:\s*([^\n]+)/i)?.[1]?.trim()||'';
    return {agentId:id,name:agentName(agent),email:agent.email||'',phone:agent.phoneNumber||agent.agent?.phone||'',role:agent.role,assignedState:agent.agent?.assignedState||'',assignedLGA:agent.agent?.assignedLGA||'',assignedWards:(agent.agent?.assignedWards||[]).join('; '),assignedPollingUnit:'',cluster,subcluster:'',postingLGA:unique(confirmed.map(p=>p.lga)),postingVillage:unique(confirmed.map(p=>p.village)),postingStatus,lgas,wards,pollingUnits,daysWorked:Object.values(counts).filter(n=>n>0).length,households:records.length,members:records.reduce((sum,h)=>sum+h.totalHouseholdMembers,0),counts};
  }).filter((row):row is NonNullable<typeof row>=>!!row).sort((a,b)=>b.daysWorked-a.daysWorked||b.households-a.households||a.name.localeCompare(b.name)||a.agentId.localeCompare(b.agentId));
  return {days,summaries,daily:[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.agentId.localeCompare(b.agentId)),postingMatches,totalHouseholds:rows.length,unattributedHouseholds:rows.filter(h=>!h.agentId).length};
}
