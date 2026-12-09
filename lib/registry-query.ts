import {locationFilter} from './location-filter';
import type { Prisma } from "@prisma/client";
import { activityPeriod } from './reporting/agent-metrics';

export function registryPage(params: URLSearchParams, defaultLimit = 20) {
  const positive = (value: string | null, fallback: number, max: number) => value && /^\d+$/.test(value) && Number(value) > 0 ? Math.min(Number(value), max) : fallback;
  const page = positive(params.get("page"), 1, 100_000);
  const limit = positive(params.get("limit"), defaultLimit, 100);
  return {page, limit, skip: (page - 1) * limit};
}

export function farmRegistryWhere(params: URLSearchParams): Prisma.FarmWhereInput {
  const search = params.get("search")?.trim().slice(0, 200);
  const state = params.get("state")?.trim().slice(0, 100);
  const where: Prisma.FarmWhereInput = {};
  if(params.get("householdId"))where.householdId=params.get("householdId")!;
  if (params.get("farmerId")) where.farmerId = params.get("farmerId")!;
  if (state && state !== "all") {
    const aliases = state === "FCT" ? ["FCT", "FCT - Abuja", "Abuja", "FCT Abuja", "Federal Capital Territory"] : [state, `${state} State`];
    where.AND = [{OR: aliases.map(alias => ({farmState: {equals: alias, mode: "insensitive"}}))}];
  }
  for(const [query,field] of [['lga','farmLocalGovernment'],['ward','farmWard'],['pollingUnit','farmPollingUnit']] as const){const value=params.get(query);if(value&&value!=='all')where[field]=locationFilter(value);}
  if (search) where.OR = [
    {id: {contains: search, mode: "insensitive"}},
    {primaryCrop: {contains: search, mode: "insensitive"}},
    {farmer: {firstName: {contains: search, mode: "insensitive"}}},
    {farmer: {lastName: {contains: search, mode: "insensitive"}}},
    {farmer: {nin: {contains: search, mode: "insensitive"}}},
    {household:{OR:[{houseNumber:{contains:search,mode:'insensitive'}},{headFirstName:{contains:search,mode:'insensitive'}},{headLastName:{contains:search,mode:'insensitive'}}]}},
    {farmer: {AND: search.split(/\s+/).map(part => ({OR: [{firstName: {contains: part, mode: "insensitive"}}, {lastName: {contains: part, mode: "insensitive"}}]}))}},
  ];
  return where;
}

export function farmRegistryOrder(sort: string | null): Prisma.FarmOrderByWithRelationInput[] {
  const primary: Prisma.FarmOrderByWithRelationInput = sort === "oldest" ? {createdAt: "asc"} : sort === "crop" ? {primaryCrop: "asc"} : sort === "size" ? {farmSize: {sort: "desc", nulls: "last"}} : {createdAt: "desc"};
  return [primary, {id: "asc"}];
}

export function clusterRegistryWhere(params: URLSearchParams): Prisma.ClusterWhereInput {
  const search = params.get("search")?.trim().slice(0, 200);
  const status = params.get("status");
  const where: Prisma.ClusterWhereInput = {};
  if (status === "active" || status === "inactive") where.isActive = status === "active";
  if (search) where.OR = [
    ...["title", "description", "clusterLeadFirstName", "clusterLeadLastName", "clusterLeadEmail", "clusterLeadPhone"].map(key => ({[key]: {contains: search, mode: "insensitive"}})),
    {AND: search.split(/\s+/).map(part => ({OR: [{clusterLeadFirstName: {contains: part, mode: "insensitive"}}, {clusterLeadLastName: {contains: part, mode: "insensitive"}}]}))},
  ];
  return where;
}

export function clusterRegistryOrder(sort: string | null): Prisma.ClusterOrderByWithRelationInput[] {
  const primary: Prisma.ClusterOrderByWithRelationInput = sort === "name" ? {title: "asc"} : sort === "farmers" ? {farmers: {_count: "desc"}} : sort === "oldest" ? {createdAt: "asc"} : {createdAt: "desc"};
  return [primary, {id: "asc"}];
}

export const MOBILE_AGENT_ROLES = ['agent', 'field_agent', 'household_agent', 'data_correction_agent', 'survey_agent', 'agri_business_agent'];
export const AGENT_TYPES: Record<string, string> = {enrollment: 'agent', household: 'household_agent', correction: 'data_correction_agent', survey: 'survey_agent', agribusiness: 'agri_business_agent'};

/** Shared by the registry and CSV export so exported rows use the applied scope. */
export function agentRegistryWhere(params: URLSearchParams): Prisma.UserWhereInput {
  const search = params.get('search')?.trim().slice(0, 200);
  const status = params.get('status');
  const roleType = params.get('roleType') || params.get('type') || '';
  const role = AGENT_TYPES[roleType.toLowerCase()];
  const where: Prisma.UserWhereInput = {role: role || {in: MOBILE_AGENT_ROLES}};
  if (search) where.OR = ['displayName', 'email', 'phoneNumber', 'firstName', 'lastName'].map(key => ({[key]: {contains: search, mode: 'insensitive'}}));
  const agent: Prisma.AgentWhereInput = {};
  // Retain the legacy combined status semantics for older callers.
  if (status === 'active') {where.isActive = true; agent.status = 'active';}
  else if (status === 'inactive') where.isActive = false;
  else if (status && status !== 'all') agent.status = {equals: status, mode: 'insensitive'};
  const account = params.get('accountStatus');
  if (account === 'active' || account === 'inactive') where.isActive = account === 'active';
  const state = params.get('state')?.trim().slice(0, 100);
  if (state && state !== 'all') agent.OR = [{assignedState: {contains: state, mode: 'insensitive'}}, {state: {contains: state, mode: 'insensitive'}}];
  const lga = params.get('lga')?.trim().slice(0, 100);
  if (lga && lga !== 'all') agent.assignedLGA = {contains: lga, mode: 'insensitive'};
  const ward=params.get('ward')?.trim(),pollingUnit=params.get('pollingUnit')?.trim();
  if(ward)agent.assignedWards={has:ward};
  if(pollingUnit)agent.pollingUnit={contains:pollingUnit,mode:'insensitive'};
  const cluster = params.get('cluster')?.trim().slice(0, 200);
  if (cluster && cluster !== 'all') agent.address = {contains: cluster, mode: 'insensitive'};
  if (Object.keys(agent).length) where.agent = agent;
  return where;
}

export function agentPerformanceWhere(params: URLSearchParams): Prisma.FarmerWhereInput {
  const { start, end } = activityPeriod(params);
  return { createdAt: { ...(start ? {gte: start} : {}), lt: end } };
}

export function agentRegistryOrder(sort: string | null): Prisma.UserOrderByWithRelationInput[] {
  const locations:Record<string,Prisma.UserOrderByWithRelationInput>={state:{agent:{assignedState:'asc'}},lga:{agent:{assignedLGA:'asc'}},ward:{agent:{assignedWards:'asc'}},pollingUnit:{agent:{pollingUnit:'asc'}}};
  return [locations[sort||''] || (sort === 'name' ? {displayName: 'asc'} : sort === 'oldest' ? {createdAt: 'asc'} : {createdAt: 'desc'}), {id: 'asc'}];
}

export const NIGERIAN_STATES = ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"];
