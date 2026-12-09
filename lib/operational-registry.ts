import {locationFilter} from './location-filter';
import { householdClusterWhere,householdProgram } from './household-program';
import type { Prisma } from '@prisma/client';
import { clusterScope,hierarchyReady } from './cluster-hierarchy';
import { agentRegistryWhere } from './registry-query';
import { ReportInputError } from './reporting/periods';

export function householdOrder(value:string|null):Prisma.HouseholdOrderByWithRelationInput[]{
  const choices:Record<string,Prisma.HouseholdOrderByWithRelationInput>={oldest:{createdAt:'asc'},state:{state:'asc'},lga:{lga:'asc'},ward:{ward:'asc'},pollingUnit:{pollingUnit:'asc'},children:{childrenCount:'desc'},wives:{wivesCount:'desc'},members:{totalHouseholdMembers:'desc'},animals:{totalAnimalsCount:'desc'}};
  return [choices[value||'']||{createdAt:'desc'},{id:'asc'}];
}
export async function householdOperationalFilters(params:URLSearchParams,where:Prisma.HouseholdWhereInput){
  for(const field of ['state','lga','ward','pollingUnit'] as const){const value=params.get(field);if(value&&value!=='all')where[field]=locationFilter(value);}
  for(const [query,field] of [['children','childrenCount'],['wives','wivesCount'],['members','totalHouseholdMembers'],['animals','totalAnimalsCount'],['cattle','cattleCount'],['goats','goatsCount'],['sheep','sheepCount'],['birds','poultryCount']] as const){
    const bounds:{gte?:number;lte?:number}={};
    for(const [prefix,operator] of [['min','gte'],['max','lte']] as const){const raw=params.get(`${prefix}_${query}`);if(raw){if(!/^\d+$/.test(raw)||Number(raw)>2147483647)throw new ReportInputError('Count filters must be nonnegative whole numbers.');bounds[operator]=Number(raw);}}
    if(bounds.gte!==undefined&&bounds.lte!==undefined&&bounds.gte>bounds.lte)throw new ReportInputError('Minimum count must not exceed maximum count.');
    if(Object.keys(bounds).length)where[field]=bounds;
  }
  const clusterId=params.get('clusterId');
  if(clusterId){const {ids,ready}=await clusterScope(clusterId);const scope=await householdClusterWhere(params.get('includeSubclusters')==='false'?[clusterId]:ids,ready);const prior=where.AND;where.AND=[...(Array.isArray(prior)?prior:prior?[prior]:[]),scope];}
  return where;
}
export async function operationalAgentWhere(params:URLSearchParams):Promise<Prisma.UserWhereInput>{
  const where=agentRegistryWhere(params),clusterId=params.get('clusterId');
  if(await hierarchyReady()){
    const geography=['state','lga','ward','pollingUnit'].filter(key=>params.get(key)&&params.get(key)!=='all');
    if(geography.length){
      const baseParams=new URLSearchParams(params);geography.forEach(key=>baseParams.delete(key));
      const base=agentRegistryWhere(baseParams),now=new Date();
      const location=Object.fromEntries(geography.map(key=>[key,{contains:params.get(key)!.trim(),mode:'insensitive'}]));
      delete where.agent;
      Object.assign(where,base,{AND:[{OR:[{agent:agentRegistryWhere(params).agent},{clusterAssignments:{some:{...location,startsAt:{lte:now},OR:[{endsAt:null},{endsAt:{gt:now}}]}}}]}]});
    }
  }
  if(clusterId){const {ids,ready}=await clusterScope(clusterId),scope=params.get('includeSubclusters')==='false'?[clusterId]:ids,now=new Date(),program=await householdProgram();const membership:Prisma.UserWhereInput[]=[];
    if(ready)membership.push({clusterAssignments:{some:{clusterId:{in:scope},startsAt:{lte:now},OR:[{endsAt:null},{endsAt:{gt:now}}]}}});
    if(program&&scope.includes(program.clusterId))membership.push({capturedHouseholds:{some:await householdClusterWhere(scope,ready)}},{role:'household_agent'});
    const prior=where.AND;where.AND=[...(Array.isArray(prior)?prior:prior?[prior]:[]),{OR:membership.length?membership:[{id:{in:[]}}]}];
  }
  return where;
}
