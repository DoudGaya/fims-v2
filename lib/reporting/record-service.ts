import { operationalAgentWhere } from '@/lib/operational-registry';
import { clusterNodes } from '@/lib/cluster-hierarchy';
import { clusterDescendants } from '@/lib/cluster-tree';
import { householdClusterWhere } from '@/lib/household-program';
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { agentRegistryOrder } from "@/lib/registry-query";
import { type DatasetId, type ReportFilters, REPORT_DATASETS } from "./catalog";
import { reportingRecordSource } from "./service";
import { getAgentPerformance } from "./agent-performance";
import type { ExportColumn, ExportDocument, ExportValue } from "./export-model";
import { resolvePeriod, ReportInputError } from "./periods";

const sql = Prisma.sql,
  raw = Prisma.raw;
const person = (alias: string) =>
  raw(
    `COALESCE(NULLIF(TRIM(CONCAT_WS(' ',${alias}."firstName",${alias}."lastName")),''),${alias}."displayName")`,
  );
const farmer = raw(`TRIM(CONCAT_WS(' ',f."firstName",f."lastName"))`);
const userName = (expression: Prisma.Sql) =>
  sql`(SELECT ${person("u")} FROM users u WHERE u.id=${expression})`;
function expressions(id: DatasetId): Record<string, Prisma.Sql> {
  const common = { id: sql`r.id` };
  const defs: Record<DatasetId, Record<string, Prisma.Sql>> = {
    agents: {
      name: person("r"),
      email: sql`r.email`,
      phone: sql`r."phoneNumber"`,
      role: sql`r.role`,
      state: sql`COALESCE(NULLIF(TRIM(a."assignedState"),''),a.state)`,
      lga: sql`COALESCE(NULLIF(TRIM(a."assignedLGA"),''),a."localGovernment")`,
      status: sql`a.status`,
      isActive: sql`r."isActive"`,
    },
    farmers: {
      name: sql`TRIM(CONCAT_WS(' ',r."firstName",r."lastName"))`,
      phone: sql`r.phone`,
      email: sql`r.email`,
      state: sql`r.state`,
      lga: sql`r.lga`,
      status: sql`r.status`,
      cluster: sql`(SELECT title FROM clusters WHERE id=r."clusterId")`,
      farmCount: sql`COALESCE(fc.value,0)`,
    },
    farms: {
      farmerId:sql`r."farmerId"`,householdId:sql`r."householdId"`,houseNumber:sql`h."houseNumber"`,capturedById:sql`COALESCE(r."capturedById",f."agentId",h."agentId")`,
      farmerName: sql`CASE WHEN f.id IS NOT NULL THEN TRIM(CONCAT_WS(' ',f."firstName",f."lastName")) ELSE TRIM(CONCAT_WS(' ',h."headFirstName",h."headLastName")) END`,
      crop: sql`r."primaryCrop"`,
      hectares: sql`r."farmSize"`,
      state: sql`COALESCE(NULLIF(TRIM(r."farmState"),''),f.state,h.state)`,
      ownership: sql`r."farmOwnership"`,
    },
    households: {
      houseNumber: sql`r."houseNumber"`,
      name: sql`TRIM(CONCAT_WS(' ',r."headFirstName",r."headLastName"))`,
      phone: sql`r."headPhone"`,
      state: sql`r.state`,
      lga: sql`r.lga`,
      ward: sql`r.ward`,
      members: sql`r."totalHouseholdMembers"`,
      children: sql`r."childrenCount"`,
      wives: sql`r."wivesCount"`,otherDependents:sql`r."otherDependentsCount"`,pollingUnit:sql`r."pollingUnit"`,
      smallRuminants:sql`r."goatsCount"+r."sheepCount"`,largeRuminants:sql`r."cattleCount"`,equines:sql`r."horsesCount"+r."donkeysCount"`,birds:sql`r."poultryCount"`,totalAnimals:sql`r."totalAnimalsCount"`,
      hasPUE: sql`r."hasPUE"`,
      status: sql`r."interventionStatus"`,
    },
    businesses: {
      name: sql`r."businessName"`,
      contactName: sql`r."contactName"`,
      email: sql`r.email`,
      phone: sql`r.phone`,
      type: sql`r."businessType"`,
      state: sql`r.state`,
      status: sql`r.status`,
      kyb: sql`r."kybStatus"`,
    },
    clusters: {
      name: sql`r.title`,
      leadName: sql`TRIM(CONCAT_WS(' ',r."clusterLeadFirstName",r."clusterLeadLastName"))`,
      email: sql`r."clusterLeadEmail"`,
      state: sql`r."clusterLeadState"`,
      lga: sql`r."clusterLeadLGA"`,
      isActive: sql`r."isActive"`,
      farmerCount: sql`COALESCE(fc.value,0)`,
      householdCount: sql`NULL`,
    },
    certificates: {
      reference: sql`r."certificateId"`,
      farmerName: farmer,
      status: sql`r.status`,
      expiryAt: sql`r."expiryDate"`,
    },
    surveys: {
      title: sql`r.title`,
      isActive: sql`r."isActive"`,
      questionCount: sql`COALESCE(qc.value,0)`,
      responseCount: sql`COALESCE(rc.value,0)`,
      publishedAt: sql`r."publishedAt"`,
    },
    responses: {
      survey: sql`s.title`,
      farmerName: farmer,
      submitter: userName(sql`r."submittedByUserId"`),
    },
    corrections: {
      farmerName: farmer,
      type: sql`r."correctionType"`,
      status: sql`r.status`,
      submitter: userName(sql`r."submittedBy"`),
      reviewedAt: sql`r."reviewedAt"`,
    },
    communications: {
      subject: sql`r.subject`,
      channel: sql`r.channel`,
      recipientType: sql`r."recipientType"`,
      recipientCount: sql`r."recipientCount"`,
      status: sql`r.status`,
    },
    applications: {
      title: sql`r.title`,
      business: sql`b."businessName"`,
      type: sql`r."applicationType"`,
      status: sql`r.status`,
      farmerReach: sql`r."expectedFarmerReach"`,
    },
    agreements: {
      title: sql`r.title`,
      business: sql`b."businessName"`,
      type: sql`r."agreementType"`,
      status: sql`r.status`,
      startAt: sql`r."startDate"`,
      endAt: sql`r."endDate"`,
    },
    outreach: {
      title: sql`r.title`,
      status: sql`r.status`,
      scheduledAt: sql`r."scheduledAt"`,
    },
    users: {
      name: person("r"),
      email: sql`r.email`,
      phone: sql`r."phoneNumber"`,
      role: sql`r.role`,
      isActive: sql`r."isActive"`,
      isVerified: sql`r."isVerified"`,
      lastLogin: sql`COALESCE(r."lastLogin",r."lastSSOLogin")`,
    },
    requests: { type: sql`r.kind`, status: sql`r.status` },
  };
  return { ...common, ...defs[id] };
}
const performanceKeys = new Set([
  "performance",
  "performanceCount",
  "performanceUnit",
  "farmerCount",
  "householdCount",
  "surveyCount",
  "correctionCount",
  "businessCount",
]);
function normalizeDate(value: unknown) {
  if (typeof value !== "string") return value;
  return /[zZ]$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`;
}
async function readRecordDocument(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  columns: ExportColumn[],
  now: Date,
  limit = 100000,
  db: Prisma.TransactionClient,
): Promise<ExportDocument> {
  const source = reportingRecordSource(id, filters, user, now),
    fields = expressions(id);
  fields.recordedAt = source.date;
  const selected = columns.filter(
    (column) => id !== "agents" || !performanceKeys.has(column.key),
  );
  let from = source.from;
  if (id === "farmers" && columns.some((c) => c.key === "farmCount"))
    from = sql`${from} LEFT JOIN (SELECT "farmerId" AS id,COUNT(*) AS value FROM farms GROUP BY "farmerId") fc ON fc.id=r.id`;
  if (id === "clusters" && columns.some((c) => c.key === "farmerCount"))
    from = sql`${from} LEFT JOIN (SELECT "clusterId" AS id,COUNT(*) AS value FROM farmers GROUP BY "clusterId") fc ON fc.id=r.id`;
  if (id === "surveys" && columns.some((c) => c.key === "questionCount"))
    from = sql`${from} LEFT JOIN (SELECT "surveyId" AS id,COUNT(*) AS value FROM survey_questions GROUP BY "surveyId") qc ON qc.id=r.id`;
  if (id === "surveys" && columns.some((c) => c.key === "responseCount"))
    from = sql`${from} LEFT JOIN (SELECT "surveyId" AS id,COUNT(*) AS value FROM survey_responses GROUP BY "surveyId") rc ON rc.id=r.id`;
  const args = selected.flatMap((column) => [
    sql`${column.key}`,
    fields[column.key],
  ]);
  if (id === "agents")
    args.push(sql`'__id'`, sql`r.id`, sql`'__role'`, sql`r.role`);
  if(id==='clusters'&&columns.some(c=>c.key==='householdCount'))args.push(sql`'__clusterId'`,sql`r.id`);
  const results = await db.$queryRaw<{ row: Record<string, ExportValue> }[]>(
    sql`SELECT JSONB_BUILD_OBJECT(${Prisma.join(args)}) AS row FROM ${from} WHERE ${source.where} ORDER BY ${source.date} DESC,r.id ASC LIMIT ${limit + 1}`,
  );
  if (results.length > limit)
    throw new ReportInputError(
      `More than ${limit.toLocaleString()} records match. Use a shorter period or narrower state filter${limit < 100000 ? ", or choose Excel/CSV" : ""}. No partial export was produced.`,
    );
  const rows = results.map((result) => result.row);
  if(id==='clusters'&&columns.some(c=>c.key==='householdCount')){const {nodes,ready}=await clusterNodes(db);for(const row of rows){const ids=clusterDescendants(nodes,String(row.__clusterId));row.householdCount=await db.household.count({where:{AND:[await householdClusterWhere(ids,ready,db),{createdAt:{lt:now}}]}});delete row.__clusterId;}}
  if (id === "agents") {
    const period = resolvePeriod(filters, now);
    const params = new URLSearchParams();
    if (period.start)
      params.set(
        "startDate",
        new Date(period.start.getTime() + 3600000).toISOString().slice(0, 10),
      );
    const performance = await getAgentPerformance(
      rows.map((row) => ({ id: String(row.__id), role: String(row.__role) })),
      params,
      period.end,
      db,
    );
    rows.forEach((row) => {
      const metrics = performance.get(String(row.__id))!;
      Object.assign(row, metrics, {
        performance: `${metrics.performanceCount} ${metrics.performanceUnit}`,
      });
      delete row.__id;
      delete row.__role;
    });
  }
  for (const row of rows)
    for (const column of columns)
      if (column.kind === "date" && row[column.key])
        row[column.key] = normalizeDate(row[column.key]) as ExportValue;
  return {
    title: `${REPORT_DATASETS.find((dataset) => dataset.id === id)!.label} record report`,
    generatedAt: now.toISOString(),
    scope: [
      `Period: ${filters.preset === "custom" ? `${filters.start} to ${filters.end}` : filters.preset} (Africa/Lagos)`,
      `State: ${filters.state || "All states"}`,
      `Rows: ${rows.length.toLocaleString()}`,
      `Date basis: ${source.timeBasis || "Record creation date"}`,
    ],
    tables: [
      {
        title: "Records",
        columns,
        rows: rows.map((row) =>
          Object.fromEntries(
            columns.map((column) => [column.key, row[column.key] ?? null]),
          ),
        ),
        notes:
          id === "agents"
            ? [
                "Agents are selected by their join date. Performance counts measure actual activity in the selected period.",
              ]
            : [],
      },
    ],
  };
}

async function readAgentRegistryDocument(
  params: URLSearchParams,
  columns: ExportColumn[],
  now: Date,
  limit = 100000,
  db: Prisma.TransactionClient,
): Promise<ExportDocument> {
  const where = await operationalAgentWhere(params);
  where.createdAt = { lt: now };
  const requestedIds = params.get("ids")?.split(",").filter(Boolean);
  if (requestedIds?.length) {
    if (requestedIds.length > 1000)
      throw new ReportInputError(
        "Select at most 1,000 agents for one selected-row export.",
      );
    where.id = { in: requestedIds };
  }
  const agents = await db.user.findMany({
    where,
    orderBy: agentRegistryOrder(params.get("sort")),
    take: limit + 1,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      displayName: true,
      email: true,
      phoneNumber: true,
      role: true,
      isActive: true,
      createdAt: true,
      agent: {
        select: {
          assignedState: true,
          state: true,
          assignedLGA: true,
          localGovernment: true,
          status: true,
        },
      },
    },
  });
  if (agents.length > limit)
    throw new ReportInputError(
      `More than ${limit.toLocaleString()} agents match. Narrow the filters or use Excel/CSV.`,
    );
  const performance = await getAgentPerformance(agents, params, now, db);
  const rows = agents.map((agent) => {
    const counts = performance.get(agent.id)!;
    const values: Record<string, ExportValue> = {
      id: agent.id,
      name:
        [agent.firstName, agent.lastName].filter(Boolean).join(" ") ||
        agent.displayName,
      email: agent.email,
      phone: agent.phoneNumber,
      role: agent.role,
      isActive: agent.isActive,
      state: agent.agent?.assignedState || agent.agent?.state || null,
      lga: agent.agent?.assignedLGA || agent.agent?.localGovernment || null,
      status: agent.agent?.status || null,
      recordedAt: agent.createdAt.toISOString(),
      ...counts,
      performance: `${counts.performanceCount} ${counts.performanceUnit}`,
    };
    return Object.fromEntries(
      columns.map((column) => [column.key, values[column.key] ?? null]),
    );
  });
  return {
    title: "Agent performance report",
    generatedAt: now.toISOString(),
    scope: [
      `Agents matching the applied registry filters: ${rows.length}`,
      `Activity: ${params.get("startDate") || "All recorded history"} to ${params.get("endDate") || "Now"} (Africa/Lagos)`,
      ...["search", "state", "roleType", "status", "accountStatus", "lga"]
        .filter((key) => params.get(key) && params.get(key) !== "all")
        .map((key) => `${key}: ${params.get(key)}`),
    ],
    tables: [
      {
        title: "Agent performance",
        columns,
        rows,
        notes: [
          "Performance counts come from linked farmers, households, submitted survey responses, submitted corrections or created agri-business records according to agent role.",
        ],
      },
    ],
  };
}

// Keep selected rows and their activity counts in a single consistent read snapshot.
export async function recordDocument(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  columns: ExportColumn[],
  now: Date,
  limit = 100000,
) {
  return prisma.$transaction(
    (db) => readRecordDocument(id, filters, user, columns, now, limit, db),
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 60000,
    },
  );
}
export async function agentRegistryDocument(
  params: URLSearchParams,
  columns: ExportColumn[],
  now = new Date(),
  limit = 100000,
) {
  return prisma.$transaction(
    (db) => readAgentRegistryDocument(params, columns, now, limit, db),
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 60000,
    },
  );
}
