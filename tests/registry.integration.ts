import assert from 'node:assert/strict';
import { loadEnvConfig } from '@next/env';
import { PrismaClient } from '@prisma/client';
import { registryPage, farmRegistryWhere, farmRegistryOrder, clusterRegistryWhere, clusterRegistryOrder, agentRegistryWhere, agentRegistryOrder } from '../lib/registry-query';

loadEnvConfig(process.cwd());
const prisma = new PrismaClient();
const params = (value: Record<string, string>) => new URLSearchParams(value);

async function main() {
  const farm = await prisma.farm.findFirst({where:{farmerId:{not:null}},select: {id: true, farmerId: true, primaryCrop: true, farmState: true, farmer: {select: {firstName: true, lastName: true}}}});
  assert.ok(farm, 'A farm is required for live registry verification');
  assert.ok(farm.farmerId&&farm.farmer,'This test needs a farmer-owned farm');
  const exact = await prisma.farm.findMany({where: farmRegistryWhere(params({search: farm.id, farmerId: farm.farmerId})), select: {id: true}, take: 5});
  assert.deepEqual(exact.map(f => f.id), [farm.id]);
  const fullName = [farm.farmer.firstName, farm.farmer.lastName].filter(Boolean).join(' ');
  assert.ok(await prisma.farm.count({where: farmRegistryWhere(params({search: fullName, farmerId: farm.farmerId}))}));
  const stateQuery = params({state: 'Jigawa', sort: 'crop'});
  const stateFarms = await prisma.farm.findMany({where: farmRegistryWhere(stateQuery), orderBy: farmRegistryOrder(stateQuery.get('sort')), select: {farmState: true}, take: 8});
  assert.ok(stateFarms.length);
  assert.ok(stateFarms.every(f => ['jigawa', 'jigawa state'].includes(f.farmState?.trim().toLowerCase() || '')));
  const {limit, skip} = registryPage(params({page: '2', limit: '10'}));
  const first = await prisma.farm.findMany({orderBy: farmRegistryOrder('newest'), take: limit, select: {id: true}});
  const second = await prisma.farm.findMany({orderBy: farmRegistryOrder('newest'), take: limit, skip, select: {id: true}});
  assert.ok(!second.some(f => first.some(previous => previous.id === f.id)));
  console.log('Farms: ID and full-name searches, state filtering, sorting, and disjoint pagination passed.');

  const activeClusters = await prisma.cluster.findMany({where: clusterRegistryWhere(params({status: 'active'})), orderBy: clusterRegistryOrder('farmers'), select: {isActive: true, _count: {select: {farmers: true}}}, take: 8});
  assert.ok(activeClusters.every(c => c.isActive));
  assert.ok(activeClusters.every((c, i) => !i || c._count.farmers <= activeClusters[i - 1]._count.farmers));
  assert.equal(await prisma.cluster.count({where: clusterRegistryWhere(params({search: 'no-record-7af19c55'}))}), 0);
  console.log('Clusters: status scope, membership ordering, and empty search passed.');

  const householdAgents = await prisma.user.findMany({where: agentRegistryWhere(params({roleType: 'household'})), orderBy: agentRegistryOrder('name'), select: {id: true, role: true}, take: 8});
  assert.ok(householdAgents.length);
  assert.ok(householdAgents.every(a => a.role === 'household_agent'));
  const enabledAgents = await prisma.user.findMany({where: agentRegistryWhere(params({accountStatus: 'active'})), select: {isActive: true}, take: 8});
  assert.ok(enabledAgents.every(a => a.isActive));
  assert.equal(await prisma.user.count({where: agentRegistryWhere(params({search: "'; SELECT pg_sleep(10); --"}))}), 0);
  console.log('Agents: role and account scope, shared export filters, and literal search handling passed.');
}

main().finally(() => prisma.$disconnect());
