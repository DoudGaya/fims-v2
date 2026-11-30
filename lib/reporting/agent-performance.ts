import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

import {
  activityPeriod,
  performanceForRole,
  type AgentPerformance,
} from "./agent-metrics";
export { activityPeriod, performanceForRole } from "./agent-metrics";
export type { AgentPerformance } from "./agent-metrics";

export async function getAgentPerformance(
  agents: { id: string; role: string }[],
  params: URLSearchParams,
  now = new Date(),
  db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma,
) {
  const result = new Map<string, AgentPerformance>();
  if (!agents.length) return result;
  const { start, end } = activityPeriod(params, now);
  // Bound SQL parameters for large exports; combine each chunk in linear time.
  for (let offset = 0; offset < agents.length; offset += 1000) {
    const batch = agents.slice(offset, offset + 1000);
    const ids = Prisma.join(batch.map((agent) => agent.id));
    const sources = [
      ["farmerCount", "farmers", "agentId", "createdAt"],
      ["householdCount", "households", "agentId", "createdAt"],
      ["surveyCount", "survey_responses", "submittedByUserId", "completedAt"],
      ["correctionCount", "data_corrections", "submittedBy", "createdAt"],
      [
        "businessCount",
        "business_stakeholders",
        "createdByUserId",
        "createdAt",
      ],
    ];
    const statements = sources.map(([kind, table, owner, date]) => {
      const o = Prisma.raw(`"${owner}"`),
        d = Prisma.raw(`"${date}"`);
      return Prisma.sql`SELECT ${kind} AS kind, ${o} AS id, COUNT(*)::bigint AS count FROM ${Prisma.raw(table)} WHERE ${o} IN (${ids}) AND ${d} < ${end} ${start ? Prisma.sql`AND ${d} >= ${start}` : Prisma.empty} GROUP BY ${o}`;
    });
    const rows = await db.$queryRaw<
      { kind: string; id: string; count: bigint }[]
    >(Prisma.sql`${Prisma.join(statements, " UNION ALL ")}`);
    const counts = new Map<string, Partial<AgentPerformance>>();
    for (const row of rows)
      counts.set(row.id, {
        ...counts.get(row.id),
        [row.kind]: Number(row.count),
      });
    for (const agent of batch) {
      result.set(
        agent.id,
        performanceForRole(agent.role, counts.get(agent.id) || {}),
      );
    }
  }
  return result;
}
