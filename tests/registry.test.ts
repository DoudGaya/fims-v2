import assert from 'node:assert/strict';
import { registryPage, farmRegistryWhere, farmRegistryOrder, clusterRegistryWhere, clusterRegistryOrder, agentRegistryWhere, agentPerformanceWhere, agentRegistryOrder } from '../lib/registry-query';

const params = (value: string) => new URLSearchParams(value);
assert.deepEqual(registryPage(params('page=-2&limit=0')), {page: 1, limit: 20, skip: 0});
assert.equal(registryPage(params('limit=9999')).limit, 100);
assert.equal(registryPage(params('page=3&limit=20')).skip, 40);

// Applying a state must narrow a search, rather than overwrite its OR terms.
const farms = farmRegistryWhere(params('search=Ahmed+Idris&state=Jigawa&farmerId=owner-1'));
assert.equal(farms.farmerId, 'owner-1');
assert.ok(farms.AND && farms.OR);
assert.match(JSON.stringify(farms), /Jigawa State/);
assert.match(JSON.stringify(farms), /Ahmed/);
assert.match(JSON.stringify(farmRegistryWhere(params('state=FCT'))), /Federal Capital Territory/);
assert.deepEqual(farmRegistryOrder('untrusted-sort'), farmRegistryOrder(null));

const clusters = clusterRegistryWhere(params('search=Dauda&status=inactive'));
assert.equal(clusters.isActive, false);
assert.ok(clusters.OR?.length);
assert.deepEqual(clusterRegistryOrder('untrusted-sort'), clusterRegistryOrder(null));

// Enabled account access is independent of recruitment and does not exclude missing profiles.
const enabled = agentRegistryWhere(params('accountStatus=active'));
assert.equal(enabled.isActive, true);
assert.equal(enabled.agent, undefined);
const household = agentRegistryWhere(params('roleType=household&accountStatus=inactive&status=Enrolled&state=Jigawa'));
assert.equal(household.role, 'household_agent');
assert.equal(household.isActive, false);
assert.ok(household.agent);
assert.deepEqual(agentRegistryOrder('untrusted-sort'), agentRegistryOrder(null));
assert.deepEqual(agentPerformanceWhere(params('startDate=invalid&endDate=invalid')), {});
const range = agentPerformanceWhere(params('startDate=2026-11-01T00:00:00%2B01:00&endDate=2026-11-28T23:59:59.999%2B01:00'));
assert.match(JSON.stringify(range), /2026-10-31T23:00:00.000Z/);
assert.match(JSON.stringify(range), /2026-11-28T22:59:59.999Z/);

console.log('Registry query checks passed: combined filters, account/recruitment separation, safe ordering, pagination and date boundaries.');
