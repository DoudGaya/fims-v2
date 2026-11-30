import { loadEnvConfig } from "@next/env";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma";
import {
  REPORT_DATASETS,
  DEFAULT_REPORT_FILTERS,
  AGENT_ROLES,
  type DatasetId,
} from "../lib/reporting/catalog";
import { RECORD_FIELDS, selectedFields } from "../lib/reporting/record-fields";
import {
  recordDocument,
  agentRegistryDocument,
} from "../lib/reporting/record-service";
import { getDatasetReport, supportsGeography } from "../lib/reporting/service";
import { getAgentPerformance } from "../lib/reporting/agent-performance";
import { resolvePeriod } from "../lib/reporting/periods";
loadEnvConfig(process.cwd());

async function main() {
  const now = new Date(),
    user = { id: "reporting-readonly-check", role: "admin" },
    filters = DEFAULT_REPORT_FILTERS,
    period = resolvePeriod(filters, now);
  const sources: Record<DatasetId, [string, string]> = {
    farmers: ["farmers", "createdAt"],
    farms: ["farms", "createdAt"],
    agents: ["users", "createdAt"],
    households: ["households", "createdAt"],
    businesses: ["business_stakeholders", "createdAt"],
    clusters: ["clusters", "createdAt"],
    certificates: ["certificates", "issuedDate"],
    surveys: ["surveys", "createdAt"],
    responses: ["survey_responses", "completedAt"],
    corrections: ["data_corrections", "createdAt"],
    communications: ["communication_logs", "sentAt"],
    applications: ["business_applications", "createdAt"],
    agreements: ["partnership_agreements", "createdAt"],
    outreach: ["outreach_plans", "createdAt"],
    users: ["users", "createdAt"],
    requests: ["", "createdAt"],
  };
  for (const { id } of REPORT_DATASETS) {
    const report = await getDatasetReport(id, filters, user, now);
    const [table, date] = sources[id];
    const from =
      id === "requests"
        ? Prisma.sql`(SELECT "createdAt" FROM api_access_requests UNION ALL SELECT "createdAt" FROM zora_access_requests UNION ALL SELECT "createdAt" FROM farm_delete_requests UNION ALL SELECT "createdAt" FROM household_delete_requests UNION ALL SELECT "createdAt" FROM account_delete_requests) r`
        : Prisma.raw(`${table} r`);
    const [count] = await prisma.$queryRaw<{ total: bigint; period: bigint }[]>(
      Prisma.sql`SELECT COUNT(*) FILTER (WHERE ${Prisma.raw(`r."${date}"`)} < ${period.end}) AS total,COUNT(*) FILTER (WHERE ${Prisma.raw(`r."${date}"`)} >= ${period.start} AND ${Prisma.raw(`r."${date}"`)} < ${period.end}) AS period FROM ${from} WHERE ${id === "agents" ? Prisma.sql`r.role IN (${Prisma.join(AGENT_ROLES)})` : Prisma.sql`TRUE`}`,
    );
    assert.equal(
      report.total,
      Number(count.total),
      `${id}: independent table total`,
    );
    assert.equal(
      report.period,
      Number(count.period),
      `${id}: independent period total`,
    );
    const document = await recordDocument(
      id,
      filters,
      user,
      RECORD_FIELDS[id],
      now,
    );
    assert.equal(
      document.tables[0].rows.length,
      report.period,
      `${id}: record export must match visual period population`,
    );
    document.tables[0].rows.forEach((row) =>
      assert.deepEqual(
        Object.keys(row),
        RECORD_FIELDS[id].map((c) => c.key),
      ),
    );
    if (supportsGeography(id))
      assert.equal(
        report.geography.reduce((n, p) => n + p.value, 0),
        report.period,
      );
    console.log(
      JSON.stringify({
        dataset: id,
        independentCounts: true,
        allFields: true,
        exportRows: document.tables[0].rows.length,
      }),
    );
  }
  const agents = await prisma.user.findMany({
    where: { role: "household_agent" },
    select: { id: true, role: true },
  });
  const metrics = await getAgentPerformance(agents, new URLSearchParams(), now);
  const independent = await prisma.household.groupBy({
    by: ["agentId"],
    where: { agentId: { in: agents.map((a) => a.id) }, createdAt: { lt: now } },
    _count: { id: true },
  });
  const doc = await agentRegistryDocument(
    new URLSearchParams({ roleType: "household" }),
    selectedFields("agents", "id,performanceCount,performance,householdCount"),
    now,
  );
  assert.equal(doc.tables[0].rows.length, agents.length);
  let total = 0;
  for (const agent of agents) {
    const count =
      independent.find((g) => g.agentId === agent.id)?._count.id || 0;
    const row = doc.tables[0].rows.find((row) => row.id === agent.id)!;
    assert.equal(metrics.get(agent.id)!.performanceCount, count);
    assert.equal(row.performanceCount, count);
    assert.equal(row.householdCount, count);
    assert.equal(row.performance, `${count} households`);
    total += count;
  }
  assert.ok(total > 0, "Regression must verify nonzero household activity");
  const scopedUser = { id: "reporting-nonexistent-agent", role: "agent" };
  for (const id of [
    "farmers",
    "farms",
    "households",
    "businesses",
    "responses",
    "corrections",
  ] as DatasetId[]) {
    const doc = await recordDocument(
      id,
      filters,
      scopedUser,
      selectedFields(id, null),
      now,
    );
    assert.equal(doc.tables[0].rows.length, 0, `${id}: export row scope`);
  }
  const stateFilters = { ...filters, state: "Jigawa" },
    stateReport = await getDatasetReport("households", stateFilters, user, now),
    stateDoc = await recordDocument(
      "households",
      stateFilters,
      user,
      selectedFields("households", "id,state"),
      now,
    );
  assert.equal(stateDoc.tables[0].rows.length, stateReport.period);
  await assert.rejects(
    () =>
      recordDocument(
        "farmers",
        filters,
        user,
        selectedFields("farmers", "id"),
        now,
        1,
      ),
    /No partial export/,
  );
  console.log(
    JSON.stringify({
      householdAgents: agents.length,
      householdPerformance: total,
      independentPerformance: true,
      stateAndRowScope: true,
      overflowRejected: true,
    }),
  );
}
main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Check failed");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
