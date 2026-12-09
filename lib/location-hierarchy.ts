import prisma from './prisma';
import { ReportInputError } from './reporting/periods';

export type CaptureLocation={state:string;lga:string;ward:string;pollingUnit:string};
export const locationKey=(value:string)=>{const key=value.toLowerCase().replace(/\bstate\b/g,'').replace(/[^a-z0-9]/g,'');return ['fct','abuja','fctabuja','federalcapitalterritory'].includes(key)?'fct':key;};
const find=(rows:{id:string;name:string}[],value:string)=>rows.find(row=>row.id===value||locationKey(row.name)===locationKey(value));
const display=(value:string)=>value.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bFct\b/g,'FCT');
const merge=(rows:{id:string;name:string}[],names:string[],parent:string)=>{const options=new Map<string,{id:string;name:string}>();for(const row of rows)if(locationKey(row.name)&&!options.has(locationKey(row.name)))options.set(locationKey(row.name),row);for(const name of names)if(locationKey(name)&&!options.has(locationKey(name)))options.set(locationKey(name),{id:`catalog:${parent}:${name}`,name:display(name)});return [...options.values()].sort((a,b)=>a.name.localeCompare(b.name));};
/** Resolve names and legacy slugs against the actual master hierarchy, never guessed geography. */
export async function locationOptions(input:Partial<CaptureLocation>){
 // The existing capture catalogue supplies missing master rows without inventing places.
 const module:unknown=await import('./data/hierarchical-data');
 const {hierarchicalData}=module as {hierarchicalData:{state:string;lgas:{lga:string;wards:{ward:string;polling_units:string[]}[]}[]}[]};
 const stateRows=await prisma.state.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
 const states=merge(stateRows,hierarchicalData.map(s=>s.state),'');
 const state=input.state?find(states,stateRows.find(r=>r.id===input.state)?.name||input.state):undefined;
 const catalogState=state?hierarchicalData.find(s=>locationKey(s.state)===locationKey(state.name)):undefined;
 const lgaRows=state?await prisma.localGovernment.findMany({where:{stateId:{in:stateRows.filter(r=>locationKey(r.name)===locationKey(state.name)).map(r=>r.id)}},select:{id:true,name:true},orderBy:{name:'asc'}}):[];
 const lgas=state?merge(lgaRows,catalogState?.lgas.map(l=>l.lga)||[],state.id):[];
 const lga=input.lga?find(lgas,lgaRows.find(r=>r.id===input.lga)?.name||input.lga):undefined;
 const catalogLga=lga?catalogState?.lgas.find(l=>locationKey(l.lga)===locationKey(lga.name)):undefined;
 const wardRows=lga?await prisma.ward.findMany({where:{localGovernmentId:{in:lgaRows.filter(r=>locationKey(r.name)===locationKey(lga.name)).map(r=>r.id)}},select:{id:true,name:true},orderBy:{name:'asc'}}):[];
 const wards=lga?merge(wardRows,catalogLga?.wards.map(w=>w.ward)||[],lga.id):[];
 const ward=input.ward?find(wards,wardRows.find(r=>r.id===input.ward)?.name||input.ward):undefined;
 const catalogWard=ward?catalogLga?.wards.find(w=>locationKey(w.ward)===locationKey(ward.name)):undefined;
 const pollingRows=ward?await prisma.pollingUnit.findMany({where:{wardId:{in:wardRows.filter(r=>locationKey(r.name)===locationKey(ward.name)).map(r=>r.id)}},select:{id:true,name:true},orderBy:{name:'asc'}}):[];
 const pollingUnits=ward?merge(pollingRows,catalogWard?.polling_units||[],ward.id):[];
 const pollingUnit=input.pollingUnit?find(pollingUnits,pollingRows.find(r=>r.id===input.pollingUnit)?.name||input.pollingUnit):undefined;
 return {states,lgas,wards,pollingUnits,selected:{state,lga,ward,pollingUnit}};
}
export async function validateCaptureLocation(input:CaptureLocation){
 const {selected}=await locationOptions(input);
 for(const field of ['state','lga','ward','pollingUnit'] as const)if(!selected[field])throw new ReportInputError(`Choose a valid ${field==='lga'?'LGA':field==='pollingUnit'?'polling unit':field} within its selected parent location. If the master list is incomplete, ask management to update it; keep the capture as a draft.`);
 return Object.fromEntries(Object.entries(selected).map(([field,row])=>[field,row!.name])) as CaptureLocation;
}
