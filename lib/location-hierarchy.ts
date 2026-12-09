import prisma from './prisma';
import { ReportInputError } from './reporting/periods';

export type CaptureLocation={state:string;lga:string;ward:string;pollingUnit:string};
export const locationKey=(value:string)=>{const key=value.toLowerCase().replace(/\bstate\b/g,'').replace(/[^a-z0-9]/g,'');return ['fct','abuja','fctabuja','federalcapitalterritory'].includes(key)?'fct':key;};
const find=(rows:{id:string;name:string}[],value:string)=>rows.find(row=>row.id===value||locationKey(row.name)===locationKey(value));
const display=(value:string)=>value.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bFct\b/g,'FCT');
const merge=(rows:{id:string;name:string}[],names:string[],parent:string)=>{const keys=new Set(rows.map(row=>locationKey(row.name)));return [...rows,...names.filter(name=>!keys.has(locationKey(name))).map(name=>({id:`catalog:${parent}:${name}`,name:display(name)}))].sort((a,b)=>a.name.localeCompare(b.name));};
/** Resolve names and legacy slugs against the actual master hierarchy, never guessed geography. */
export async function locationOptions(input:Partial<CaptureLocation>){
 // The existing capture catalogue supplies missing master rows without inventing places.
 const module:unknown=await import('./data/hierarchical-data');
 const {hierarchicalData}=module as {hierarchicalData:{state:string;lgas:{lga:string;wards:{ward:string;polling_units:string[]}[]}[]}[]};
 const states=merge(await prisma.state.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),hierarchicalData.map(s=>s.state),'');
 const state=input.state?find(states,input.state):undefined;
 const catalogState=state?hierarchicalData.find(s=>locationKey(s.state)===locationKey(state.name)):undefined;
 const lgas=state?merge(await prisma.localGovernment.findMany({where:{stateId:state.id},select:{id:true,name:true},orderBy:{name:'asc'}}),catalogState?.lgas.map(l=>l.lga)||[],state.id):[];
 const lga=input.lga?find(lgas,input.lga):undefined;
 const catalogLga=lga?catalogState?.lgas.find(l=>locationKey(l.lga)===locationKey(lga.name)):undefined;
 const wards=lga?merge(await prisma.ward.findMany({where:{localGovernmentId:lga.id},select:{id:true,name:true},orderBy:{name:'asc'}}),catalogLga?.wards.map(w=>w.ward)||[],lga.id):[];
 const ward=input.ward?find(wards,input.ward):undefined;
 const catalogWard=ward?catalogLga?.wards.find(w=>locationKey(w.ward)===locationKey(ward.name)):undefined;
 const pollingUnits=ward?merge(await prisma.pollingUnit.findMany({where:{wardId:ward.id},select:{id:true,name:true},orderBy:{name:'asc'}}),catalogWard?.polling_units||[],ward.id):[];
 const pollingUnit=input.pollingUnit?find(pollingUnits,input.pollingUnit):undefined;
 return {states,lgas,wards,pollingUnits,selected:{state,lga,ward,pollingUnit}};
}
export async function validateCaptureLocation(input:CaptureLocation){
 const {selected}=await locationOptions(input);
 for(const field of ['state','lga','ward','pollingUnit'] as const)if(!selected[field])throw new ReportInputError(`Choose a valid ${field==='lga'?'LGA':field==='pollingUnit'?'polling unit':field} within its selected parent location. If the master list is incomplete, ask management to update it; keep the capture as a draft.`);
 return Object.fromEntries(Object.entries(selected).map(([field,row])=>[field,row!.name])) as CaptureLocation;
}
