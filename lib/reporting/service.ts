import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  AGENT_ROLES,
  REPORT_DATASETS,
  mergePoints,
  displayName,
  type DatasetId,
  type DatasetReport,
  type DatasetSummary,
  type ReportFilters,
} from "./catalog";
import { fillTrend, resolvePeriod } from "./periods";

type Definition = {
  from: Prisma.Sql;
  date: Prisma.Sql;
  state?: Prisma.Sql;
  owner?: Prisma.Sql;
  category: Prisma.Sql;
  categoryLabel: string;
  secondary: Prisma.Sql;
  secondaryLabel: string;
  basis?: Prisma.Sql;
  timeBasis?: string;
  geographyBasis?: string;
  metrics?: { label: string; expression: Prisma.Sql; unit?: string }[];
  checks?: { label: string; condition: Prisma.Sql }[];
};
const sql = Prisma.sql;
const raw = Prisma.raw;
async function query<T>(statement: Prisma.Sql): Promise<T[]> {
  try {
    return await prisma.$queryRaw<T[]>(statement);
  } catch (error) {
    const e = error as { code?: string; message?: string };
    if (
      !["P1001", "P1017", "P2024"].includes(e.code ?? "") &&
      !/closed the connection|connection.*closed|connection reset/i.test(
        e.message ?? "",
      )
    )
      throw error;
    // Retry a transient failure once. Read-only queries are safe to replay.
    return prisma.$queryRaw<T[]>(statement);
  }
}
const blank = (column: string) => sql`NULLIF(TRIM(${raw(column)}), '') IS NULL`;
const geoMissing = (lat: string, lng: string) =>
  sql`${raw(lat)} IS NULL OR ${raw(lng)} IS NULL OR ${raw(lat)} NOT BETWEEN -90 AND 90 OR ${raw(lng)} NOT BETWEEN -180 AND 180 OR (${raw(lat)} = 0 AND ${raw(lng)} = 0)`;
const agentBase = sql`r.role IN (${Prisma.join(AGENT_ROLES)})`;
const gender = (column: Prisma.Sql) =>
  sql`CASE WHEN LOWER(TRIM(${column})) IN ('m','male') THEN 'Male' WHEN LOWER(TRIM(${column})) IN ('f','female') THEN 'Female' ELSE ${column} END`;
const definitions: Record<DatasetId, Definition> = {
  farmers: {
    from: sql`farmers r`,
    date: sql`r."createdAt"`,
    state: sql`r.state`,
    owner: sql`r."agentId"`,
    category: sql`r.status`,
    categoryLabel: "Registration status",
    secondary: gender(sql`r.gender`),
    secondaryLabel: "Gender",
    checks: [
      { label: "Missing state", condition: blank("r.state") },
      { label: "No cluster assigned", condition: sql`r."clusterId" IS NULL` },
      {
        label: "Missing or invalid coordinates",
        condition: geoMissing("r.latitude", "r.longitude"),
      },
    ],
    metrics: [
      {
        label: "With a linked farm",
        expression: sql`COUNT(*) FILTER (WHERE r.id IN (SELECT "farmerId" FROM farms))`,
      },
      {
        label: "With an issued certificate",
        expression: sql`COUNT(*) FILTER (WHERE r.id IN (SELECT "farmerId" FROM certificates))`,
      },
    ],
  },
  farms: {
    from: sql`farms r LEFT JOIN farmers f ON f.id = r."farmerId" LEFT JOIN households h ON h.id=r."householdId"`,
    date: sql`r."createdAt"`,
    state: sql`COALESCE(NULLIF(TRIM(r."farmState"), ''), f.state,h.state)`,
    owner: sql`COALESCE(r."capturedById",f."agentId",h."agentId")`,
    geographyBasis:
      "Farm state, falling back to the linked farmer or household state when absent.",
    category: sql`r."primaryCrop"`,
    categoryLabel: "Primary enterprises",
    secondary: sql`r."farmOwnership"`,
    secondaryLabel: "Farm ownership",
    metrics: [
      {
        label: "Recorded land area",
        expression: sql`COALESCE(SUM(r."farmSize") FILTER (WHERE r."farmSize" > 0), 0)`,
        unit: "ha",
      },
      {
        label: "Farms with measured size",
        expression: sql`COUNT(*) FILTER (WHERE r."farmSize" > 0)`,
      },
    ],
    checks: [
      {
        label: "Unrecorded or nonpositive farm size",
        condition: sql`r."farmSize" IS NULL OR r."farmSize" <= 0`,
      },
      {
        label: "Missing primary enterprise",
        condition: blank('r."primaryCrop"'),
      },
      {
        label: "Missing or invalid coordinates",
        condition: geoMissing('r."farmLatitude"', 'r."farmLongitude"'),
      },
    ],
  },
  agents: {
    from: sql`users r LEFT JOIN agents a ON a."userId" = r.id`,
    date: sql`r."createdAt"`,
    state: sql`COALESCE(NULLIF(TRIM(a."assignedState"), ''), a.state)`,
    category: sql`CASE WHEN r."isActive" THEN 'Active account' ELSE 'Inactive account' END`,
    categoryLabel: "Account activation",
    secondary: sql`r.role`,
    secondaryLabel: "Agent specialisations",
    basis: agentBase,
    geographyBasis: "Assigned state, falling back to the agent profile state.",
    metrics: [
      {
        label: "Active accounts",
        expression: sql`COUNT(*) FILTER (WHERE r."isActive")`,
      },
      { label: "With an agent profile", expression: sql`COUNT(a.id)` },
    ],
    checks: [
      { label: "Missing agent profile", condition: sql`a.id IS NULL` },
      {
        label: "Missing assignment state",
        condition: sql`COALESCE(NULLIF(TRIM(a."assignedState"), ''), NULLIF(TRIM(a.state), '')) IS NULL`,
      },
    ],
  },
  households: {
    from: sql`households r`,
    date: sql`r."createdAt"`,
    state: sql`r.state`,
    owner: sql`r."agentId"`,
    category: sql`r."interventionStatus"`,
    categoryLabel: "Intervention stages",
    secondary: sql`r."networkType"`,
    secondaryLabel: "Network connectivity",
    metrics: [
      {
        label: "Recorded residents",
        expression: sql`COALESCE(SUM(r."totalHouseholdMembers"),0)`,
      },
      {
        label: "Children",
        expression: sql`COALESCE(SUM(r."childrenCount"),0)`,
      },
      {
        label: "PUE adopters",
        expression: sql`COUNT(*) FILTER (WHERE r."hasPUE")`,
      },
      {
        label: "Small ruminants · goats & sheep",
        expression: sql`COALESCE(SUM(r."goatsCount"+r."sheepCount"),0)`,
      },
      {label:"Large ruminants · cattle",expression:sql`COALESCE(SUM(r."cattleCount"),0)`},
      {label:"Equines · horses & donkeys",expression:sql`COALESCE(SUM(r."horsesCount"+r."donkeysCount"),0)`},
      {label:"Birds",expression:sql`COALESCE(SUM(r."poultryCount"),0)`},
      {label:"Wives",expression:sql`COALESCE(SUM(r."wivesCount"),0)`},
    ],
    checks: [
      { label: "Missing state", condition: blank("r.state") },
      { label: "No network recorded", condition: blank('r."networkType"') },
      {
        label: "Unrecorded or nonpositive member count",
        condition: sql`r."totalHouseholdMembers" <= 0`,
      },
      {
        label: "Missing or invalid coordinates",
        condition: geoMissing("r.latitude", "r.longitude"),
      },
    ],
  },
  businesses: {
    from: sql`business_stakeholders r`,
    date: sql`r."createdAt"`,
    state: sql`r.state`,
    owner: sql`r."createdByUserId"`,
    category: sql`r.status::text`,
    categoryLabel: "Engagement pipeline",
    secondary: sql`r."businessType"`,
    secondaryLabel: "Business types",
    metrics: [
      {
        label: "KYB verified",
        expression: sql`COUNT(*) FILTER (WHERE r."kybStatus"::text = 'VERIFIED')`,
      },
    ],
    checks: [
      { label: "Missing state", condition: blank("r.state") },
      { label: "Missing business type", condition: blank('r."businessType"') },
    ],
  },
  clusters: {
    from: sql`clusters r`,
    date: sql`r."createdAt"`,
    state: sql`r."clusterLeadState"`,
    geographyBasis:
      "Cluster lead state; this is not the footprint of every member farm.",
    category: sql`CASE WHEN r."isActive" THEN 'Active' ELSE 'Inactive' END`,
    categoryLabel: "Cluster status",
    secondary: sql`r."clusterLeadLGA"`,
    secondaryLabel: "Lead local governments",
    metrics: [
      {
        label: "Active clusters",
        expression: sql`COUNT(*) FILTER (WHERE r."isActive")`,
      },
    ],
    checks: [
      { label: "Missing lead state", condition: blank('r."clusterLeadState"') },
    ],
  },
  certificates: {
    from: sql`certificates r JOIN farmers f ON f.id = r."farmerId"`,
    date: sql`r."issuedDate"`,
    state: sql`f.state`,
    timeBasis: "Certificate issue date",
    category: sql`r.status`,
    categoryLabel: "Certificate status",
    secondary: sql`CASE WHEN r."expiryDate" IS NULL THEN 'No expiry recorded' WHEN r."expiryDate" < CURRENT_TIMESTAMP THEN 'Expired' ELSE 'Within expiry date' END`,
    secondaryLabel: "Expiry coverage",
    checks: [
      { label: "No expiry recorded", condition: sql`r."expiryDate" IS NULL` },
    ],
  },
  surveys: {
    from: sql`surveys r`,
    date: sql`r."createdAt"`,
    category: sql`CASE WHEN r."isActive" THEN 'Active' ELSE 'Inactive' END`,
    categoryLabel: "Survey status",
    secondary: sql`CASE WHEN r."publishedAt" IS NULL THEN 'Not published' ELSE 'Published' END`,
    secondaryLabel: "Publication",
    checks: [
      { label: "No publication date", condition: sql`r."publishedAt" IS NULL` },
    ],
  },
  responses: {
    from: sql`survey_responses r JOIN farmers f ON f.id = r."farmerId" JOIN surveys s ON s.id = r."surveyId"`,
    date: sql`r."completedAt"`,
    state: sql`f.state`,
    owner: sql`r."submittedByUserId"`,
    timeBasis: "Response completion date",
    category: sql`s.title`,
    categoryLabel: "Responses by survey",
    secondary: gender(sql`f.gender`),
    secondaryLabel: "Respondent gender",
    checks: [
      {
        label: "No submitting agent recorded",
        condition: sql`r."submittedByUserId" IS NULL`,
      },
    ],
  },
  corrections: {
    from: sql`data_corrections r JOIN farmers f ON f.id = r."farmerId"`,
    date: sql`r."createdAt"`,
    state: sql`f.state`,
    owner: sql`r."submittedBy"`,
    category: sql`r.status::text`,
    categoryLabel: "Review decisions",
    secondary: sql`r."correctionType"`,
    secondaryLabel: "Record types",
    metrics: [
      {
        label: "Awaiting review",
        expression: sql`COUNT(*) FILTER (WHERE r.status::text = 'PENDING')`,
      },
    ],
    checks: [
      {
        label: "Pending for more than 7 days",
        condition: sql`r.status::text = 'PENDING' AND r."createdAt" < CURRENT_TIMESTAMP - INTERVAL '7 days'`,
      },
    ],
  },
  communications: {
    from: sql`communication_logs r`,
    date: sql`r."sentAt"`,
    timeBasis: "Send operation timestamp",
    category: sql`r.status`,
    categoryLabel: "Send results",
    secondary: sql`r.channel`,
    secondaryLabel: "Channels",
    metrics: [
      {
        label: "Attempted recipient contacts",
        expression: sql`COALESCE(SUM(r."recipientCount"),0)`,
      },
    ],
    checks: [
      {
        label: "Failed send operations",
        condition: sql`LOWER(r.status) = 'failed'`,
      },
    ],
  },
  applications: {
    from: sql`business_applications r JOIN business_stakeholders b ON b.id = r."stakeholderId"`,
    date: sql`r."createdAt"`,
    state: sql`b.state`,
    category: sql`r.status::text`,
    categoryLabel: "Application stages",
    secondary: sql`r."applicationType"`,
    secondaryLabel: "Application types",
  },
  agreements: {
    from: sql`partnership_agreements r JOIN business_stakeholders b ON b.id = r."stakeholderId"`,
    date: sql`r."createdAt"`,
    state: sql`b.state`,
    category: sql`r.status::text`,
    categoryLabel: "Agreement stages",
    secondary: sql`r."agreementType"`,
    secondaryLabel: "Agreement types",
  },
  outreach: {
    from: sql`outreach_plans r`,
    date: sql`r."createdAt"`,
    category: sql`r.status::text`,
    categoryLabel: "Outreach stages",
    secondary: sql`CASE WHEN r."scheduledAt" IS NULL THEN 'Unscheduled' ELSE 'Scheduled' END`,
    secondaryLabel: "Scheduling",
    checks: [
      { label: "No scheduled date", condition: sql`r."scheduledAt" IS NULL` },
    ],
  },
  users: {
    from: sql`users r`,
    date: sql`r."createdAt"`,
    category: sql`CASE WHEN r."isActive" THEN 'Active' ELSE 'Inactive' END`,
    categoryLabel: "Account activation",
    secondary: sql`r.role`,
    secondaryLabel: "Roles",
    metrics: [
      {
        label: "Verified accounts",
        expression: sql`COUNT(*) FILTER (WHERE r."isVerified")`,
      },
    ],
    checks: [
      {
        label: "Never signed in",
        condition: sql`r."lastLogin" IS NULL AND r."lastSSOLogin" IS NULL`,
      },
    ],
  },
  requests: {
    from: sql`(SELECT id, status::text, "createdAt", 'API access' AS kind FROM api_access_requests UNION ALL SELECT id,status::text,"createdAt",'Zora access' FROM zora_access_requests UNION ALL SELECT id,status::text,"createdAt",'Farm deletion' FROM farm_delete_requests UNION ALL SELECT id,status::text,"createdAt",'Household deletion' FROM household_delete_requests UNION ALL SELECT id,status::text,"createdAt",'Account deletion' FROM account_delete_requests) r`,
    date: sql`r."createdAt"`,
    category: sql`r.status`,
    categoryLabel: "Request decisions",
    secondary: sql`r.kind`,
    secondaryLabel: "Request types",
    metrics: [
      {
        label: "Awaiting review",
        expression: sql`COUNT(*) FILTER (WHERE r.status = 'PENDING')`,
      },
    ],
  },
};

export function supportsGeography(id: DatasetId) {
  return Boolean(definitions[id].state);
}
/** The row export uses the same population predicates as the aggregate report. */
export function reportingRecordSource(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  now: Date,
) {
  const definition = definitions[id],
    period = resolvePeriod(filters, now);
  return {
    ...definition,
    where: sql`${scope(id, filters, user)} AND ${during(definition.date, period.start, period.end)}`,
  };
}
function normalizedState(expression: Prisma.Sql) {
  const clean = sql`TRIM(REGEXP_REPLACE(REGEXP_REPLACE(LOWER(${expression}),'[_-]+',' ','g'),'[[:space:]]+',' ','g'))`;
  return sql`CASE WHEN ${clean} IN ('fct','abuja','fct abuja','federal capital territory') THEN 'fct' ELSE REGEXP_REPLACE(${clean}, '[[:space:]]+state$', '', 'i') END`;
}
function scope(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
) {
  const d = definitions[id];
  const predicates = [d.basis ?? sql`TRUE`];
  if (filters.state) {
    if (!d.state)
      throw new Error(
        "State filtering is not available for this record type. Clear the state filter to continue.",
      );
    predicates.push(
      sql`${normalizedState(d.state)} = ${displayName(filters.state.replace(/\s+state$/i, "")).toLowerCase()}`,
    );
  }
  if (AGENT_ROLES.includes(user.role.toLowerCase())) {
    if (!d.owner)
      throw new Error(
        "This record type is not available in your reporting scope.",
      );
    predicates.push(sql`${d.owner} = ${user.id}`);
  }
  return sql`${Prisma.join(predicates, " AND ")}`;
}
function during(date: Prisma.Sql, start: Date | null, end: Date) {
  return start
    ? sql`${date} >= ${start} AND ${date} < ${end}`
    : sql`${date} < ${end}`;
}
type SummaryRow = {
  total: bigint;
  period: bigint;
  previous: bigint | null;
  latest: Date | null;
  earliest: Date | null;
};
async function summaryQuery(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  now: Date,
) {
  const d = definitions[id],
    p = resolvePeriod(filters, now),
    where = scope(id, filters, user);
  const [row] = await query<SummaryRow>(
    sql`SELECT COUNT(*) FILTER (WHERE ${d.date} < ${p.end}) AS total, COUNT(*) FILTER (WHERE ${during(d.date, p.start, p.end)}) AS period, ${p.previousStart && p.previousEnd ? sql`COUNT(*) FILTER (WHERE ${during(d.date, p.previousStart, p.previousEnd)})` : sql`NULL::bigint`} AS previous, MAX(${d.date}) FILTER (WHERE ${d.date} < ${p.end}) AS latest, MIN(${d.date}) FILTER (WHERE ${d.date} < ${p.end}) AS earliest FROM ${d.from} WHERE ${where}`,
  );
  const meta = REPORT_DATASETS.find((x) => x.id === id)!;
  return {
    row,
    p,
    d,
    where,
    summary: {
      id,
      label: meta.label,
      total: Number(row.total),
      period: Number(row.period),
      previous: row.previous === null ? null : Number(row.previous),
      latest: row.latest?.toISOString() ?? null,
    } satisfies DatasetSummary,
  };
}
export async function getSummary(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  now: Date,
): Promise<DatasetSummary> {
  try {
    return (await summaryQuery(id, filters, user, now)).summary;
  } catch {
    return {
      id,
      label: REPORT_DATASETS.find((d) => d.id === id)!.label,
      total: null,
      period: null,
      previous: null,
      latest: null,
      error:
        filters.state && !supportsGeography(id)
          ? "Not available for a state filter"
          : "Data unavailable",
    };
  }
}
export async function getSummaries(
  ids: DatasetId[],
  filters: ReportFilters,
  user: { id: string; role: string },
  now: Date,
): Promise<DatasetSummary[]> {
  const p = resolvePeriod(filters, now);
  const included = ids.filter((id) => !filters.state || supportsGeography(id));
  const statements = included.map((id) => {
    const d = definitions[id],
      where = scope(id, filters, user);
    return sql`SELECT ${id} AS id, COUNT(*) FILTER (WHERE ${d.date} < ${p.end}) AS total, COUNT(*) FILTER (WHERE ${during(d.date, p.start, p.end)}) AS period, ${p.previousStart && p.previousEnd ? sql`COUNT(*) FILTER (WHERE ${during(d.date, p.previousStart, p.previousEnd)})` : sql`NULL::bigint`} AS previous, MAX(${d.date}) FILTER (WHERE ${d.date} < ${p.end}) AS latest FROM ${d.from} WHERE ${where}`;
  });
  try {
    const rows = statements.length
      ? await query<SummaryRow & { id: DatasetId }>(
          sql`${Prisma.join(statements, " UNION ALL ")}`,
        )
      : [];
    return ids.map((id) => {
      const row = rows.find((r) => r.id === id),
        label = REPORT_DATASETS.find((d) => d.id === id)!.label;
      return row
        ? {
            id,
            label,
            total: Number(row.total),
            period: Number(row.period),
            previous: row.previous === null ? null : Number(row.previous),
            latest: row.latest?.toISOString() ?? null,
          }
        : {
            id,
            label,
            total: null,
            period: null,
            previous: null,
            latest: null,
            error: "Not available for a state filter",
          };
    });
  } catch {
    // A missing optional table must not erase every other dataset.
    const result: DatasetSummary[] = [];
    for (const id of ids) result.push(await getSummary(id, filters, user, now));
    return result;
  }
}

export async function getDatasetReport(
  id: DatasetId,
  filters: ReportFilters,
  user: { id: string; role: string },
  now: Date,
): Promise<DatasetReport> {
  const d = definitions[id],
    p = resolvePeriod(filters, now),
    where = scope(id, filters, user);
  const current = sql`${where} AND ${during(d.date, p.start, p.end)}`;
  const grouped = (expression: Prisma.Sql, predicate = current) =>
    sql`COALESCE((SELECT JSONB_AGG(g) FROM (SELECT COALESCE(NULLIF(TRIM((${expression})::text),''),'Not recorded') AS name,COUNT(*) AS value FROM ${d.from} WHERE ${predicate} GROUP BY 1 ORDER BY 2 DESC) g),'[]'::jsonb)`;
  const expressions = [
    ...(d.metrics ?? []).map((m, i) => sql`${m.expression} AS ${raw(`m${i}`)}`),
    ...(d.checks ?? []).map(
      (c, i) => sql`COUNT(*) FILTER (WHERE ${c.condition}) AS ${raw(`q${i}`)}`,
    ),
  ];
  type Snapshot = {
    summary: {
      total: number;
      period: number;
      previous: number | null;
      latest: string | null;
      earliest: string | null;
    };
    trend: { date: string; value: number }[];
    breakdown: { name: string; value: number }[];
    secondary: { name: string; value: number }[];
    geography: { name: string; value: number }[];
    states: { name: string; value: number }[];
    extras: Record<string, number>;
  };
  const localTime=sql`(${d.date} AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Lagos'`;
  const bucketTime=filters.bucket==='fortnight'?sql`DATE_BIN(INTERVAL '14 days',${localTime},TIMESTAMP '1970-01-05')`:filters.bucket==='four_month'?sql`DATE_TRUNC('year',${localTime})+FLOOR((EXTRACT(MONTH FROM ${localTime})-1)/4)*INTERVAL '4 months'`:sql`DATE_TRUNC(${filters.bucket},${localTime})`;
  const bucketKey=filters.bucket==='hour'?sql`TO_CHAR(${bucketTime},'YYYY-MM-DD"T"HH24:00:00"+01:00"')`:sql`TO_CHAR(${bucketTime},'YYYY-MM-DD')`;
  // One PostgreSQL statement means one consistent snapshot and one network round trip.
  const [snapshot] = await query<Snapshot>(sql`SELECT
    (SELECT JSONB_BUILD_OBJECT('total',COUNT(*) FILTER (WHERE ${d.date} < ${p.end}),'period',COUNT(*) FILTER (WHERE ${during(d.date, p.start, p.end)}),'previous',${p.previousStart && p.previousEnd ? sql`COUNT(*) FILTER (WHERE ${during(d.date, p.previousStart, p.previousEnd)})` : sql`NULL::bigint`},'latest',MAX(${d.date}) FILTER (WHERE ${d.date} < ${p.end}),'earliest',MIN(${d.date}) FILTER (WHERE ${d.date} < ${p.end})) FROM ${d.from} WHERE ${where}) AS summary,
    COALESCE((SELECT JSONB_AGG(t ORDER BY t.date) FROM (SELECT ${bucketKey} AS date,COUNT(*) AS value FROM ${d.from} WHERE ${current} GROUP BY 1) t),'[]'::jsonb) AS trend,
    ${grouped(d.category)} AS breakdown,${grouped(d.secondary)} AS secondary,
    ${d.state ? grouped(d.state) : sql`'[]'::jsonb`} AS geography,
    ${d.state ? grouped(d.state, where) : sql`'[]'::jsonb`} AS states,
    ${expressions.length ? sql`(SELECT TO_JSONB(e) FROM (SELECT ${Prisma.join(expressions)} FROM ${d.from} WHERE ${current}) e)` : sql`'{}'::jsonb`} AS extras`);
  const { summary, extras } = snapshot;
  // Prisma stores DateTime columns as UTC timestamp-without-time-zone values.
  // JSONB timestamps therefore need an explicit UTC designator before JS parsing.
  const utcDate = (value: string) =>
    new Date(/[zZ]$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
  const start =
    p.start ?? (summary.earliest ? utcDate(summary.earliest) : p.end);
  return {
    id,
    label: REPORT_DATASETS.find((x) => x.id === id)!.label,
    total: Number(summary.total),
    period: Number(summary.period),
    previous: summary.previous === null ? null : Number(summary.previous),
    latest: summary.latest ? utcDate(summary.latest).toISOString() : null,
    description: REPORT_DATASETS.find((x) => x.id === id)!.description,
    timeBasis: d.timeBasis ?? "Record creation date",
    geographyBasis: d.state
      ? (d.geographyBasis ??
        "Recorded state; related records use the linked parent state.")
      : null,
    start: p.start?.toISOString() ?? null,
    end: p.end.toISOString(),
    trend: summary.period
      ? fillTrend(snapshot.trend, start, p.end, filters.bucket)
      : [],
    breakdown: mergePoints(snapshot.breakdown),
    breakdownLabel: d.categoryLabel,
    secondary: mergePoints(snapshot.secondary),
    secondaryLabel: d.secondaryLabel,
    geography: mergePoints(snapshot.geography, true),
    states: mergePoints(snapshot.states, true)
      .map((x) => x.name)
      .filter((x) => x !== "Not recorded"),
    metrics: (d.metrics ?? []).map((m, i) => ({
      label: m.label,
      value: Number(extras[`m${i}`] ?? 0),
      unit: m.unit,
    })),
    checks: (d.checks ?? []).map((c, i) => ({
      label: c.label,
      affected: Number(extras[`q${i}`] ?? 0),
      total: Number(summary.period),
    })),
  };
}
