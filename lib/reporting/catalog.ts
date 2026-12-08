import { PERMISSIONS } from "@/lib/permissionConstants";

export const REPORT_DATASETS = [
  {
    id: "farmers",
    label: "Farmers",
    path: "/farmers",
    permission: PERMISSIONS.FARMERS_READ,
    description: "Farmer registrations, verification and geographic coverage.",
  },
  {
    id: "farms",
    label: "Farms",
    path: "/farms",
    permission: PERMISSIONS.FARMS_READ,
    description:
      "Registered farms, recorded hectares, enterprises and ownership.",
  },
  {
    id: "agents",
    label: "Agents",
    path: "/agents",
    permission: PERMISSIONS.AGENTS_READ,
    description: "Mobile agent accounts, activation and assignments.",
  },
  {
    id: "households",
    label: "Households",
    path: "/households",
    permission: PERMISSIONS.HOUSEHOLDS_READ,
    description:
      "Household capture, residents, connectivity and productive energy.",
  },
  {
    id: "businesses",
    label: "Agri-businesses",
    path: "/agribusiness/pipeline",
    permission: PERMISSIONS.AGRIBUSINESS_READ,
    description: "Business stakeholders, engagement stages and business types.",
  },
  {
    id: "clusters",
    label: "Clusters",
    path: "/clusters",
    permission: PERMISSIONS.CLUSTERS_READ,
    description: "Cluster creation, activation and lead geography.",
  },
  {
    id: "certificates",
    label: "Certificates",
    path: "/certificates",
    permission: PERMISSIONS.CERTIFICATES_READ,
    description: "Issued certificates, status and expiry.",
  },
  {
    id: "surveys",
    label: "Surveys",
    path: "/surveys",
    permission: PERMISSIONS.SURVEYS_READ,
    description: "Survey definitions and publication status.",
  },
  {
    id: "responses",
    label: "Survey responses",
    path: "/surveys",
    permission: PERMISSIONS.SURVEYS_RESPONSES_READ,
    description: "Submitted responses; one record per response.",
  },
  {
    id: "corrections",
    label: "Corrections",
    path: "/corrections",
    permission: PERMISSIONS.CORRECTIONS_READ,
    description: "Correction submissions, review decisions and record types.",
  },
  {
    id: "communications",
    label: "Communications",
    path: "/communications",
    permission: PERMISSIONS.COMMUNICATIONS_READ,
    description:
      "Send operations and attempted recipient contacts, not unique people.",
  },
  {
    id: "applications",
    label: "Business applications",
    path: "/agribusiness/pipeline",
    permission: PERMISSIONS.AGRIBUSINESS_READ,
    description: "Business applications and review stages.",
  },
  {
    id: "agreements",
    label: "Partnership agreements",
    path: "/agribusiness/pipeline",
    permission: PERMISSIONS.AGRIBUSINESS_READ,
    description: "Agreement records and lifecycle stages.",
  },
  {
    id: "outreach",
    label: "Outreach plans",
    path: "/agribusiness/pipeline",
    permission: PERMISSIONS.AGRIBUSINESS_READ,
    description: "Outreach plan creation and completion stages.",
  },
  {
    id: "users",
    label: "Users",
    path: "/users",
    permission: PERMISSIONS.USERS_READ,
    description: "System accounts, activation and roles.",
  },
  {
    id: "requests",
    label: "Requests",
    path: "/requests/api-access-requests",
    permission: PERMISSIONS.REQUESTS_READ,
    description:
      "API access, Zora access, farm, household and account deletion requests.",
  },
] as const;

export type DatasetId = (typeof REPORT_DATASETS)[number]["id"];
export type ReportView = "overview" | DatasetId;
export const REPORT_FREQUENCIES = [
  {id:'hour',label:'Hourly'}, {id:'day',label:'Daily'}, {id:'week',label:'Weekly (Monday start)'},
  {id:'fortnight',label:'Fortnightly (14 days)'}, {id:'month',label:'Monthly'},
  {id:'quarter',label:'Quarterly (3 months)'}, {id:'four_month',label:'Every 4 months (Jan, May, Sep)'}, {id:'year',label:'Annually'},
] as const;
export type ReportBucket = typeof REPORT_FREQUENCIES[number]['id'];
export type ReportPreset = "30d" | "90d" | "12m" | "all" | "custom";
export interface ReportFilters {
  preset: ReportPreset;
  start: string;
  end: string;
  state: string;
  bucket: ReportBucket;
}
export interface ReportPoint {
  name: string;
  value: number;
}
export interface ReportCheck {
  label: string;
  affected: number;
  total: number;
}
export interface ReportMetric {
  label: string;
  value: number;
  unit?: string;
}
export interface DatasetSummary {
  id: DatasetId;
  label: string;
  total: number | null;
  period: number | null;
  previous: number | null;
  latest: string | null;
  error?: string;
}
export interface DatasetReport extends DatasetSummary {
  description: string;
  timeBasis: string;
  geographyBasis: string | null;
  start: string | null;
  end: string;
  trend: { date: string; label: string; value: number }[];
  breakdown: ReportPoint[];
  breakdownLabel: string;
  secondary: ReportPoint[];
  secondaryLabel: string;
  geography: ReportPoint[];
  checks: ReportCheck[];
  metrics: ReportMetric[];
  states: string[];
}
export interface ReportingResponse {
  generatedAt: string;
  summaries: DatasetSummary[];
  report: DatasetReport | null;
  datasets: DatasetId[];
  scoped: boolean;
  filters: ReportFilters;
  states: string[];
}

export const DEFAULT_REPORT_FILTERS: ReportFilters = {
  preset: "12m",
  start: "",
  end: "",
  state: "",
  bucket: "month",
};
export const AGENT_ROLES = [
  "agent",
  "household_agent",
  "data_correction_agent",
  "survey_agent",
  "agri_business_agent",
  "field_agent",
];
export function allowedDatasets(permissions: readonly string[], role = "") {
  const selfScoped = AGENT_ROLES.includes(role.toLowerCase());
  const selfDatasets = [
    "farmers",
    "farms",
    "households",
    "businesses",
    "responses",
    "corrections",
  ];
  return REPORT_DATASETS.filter(
    (d) =>
      permissions.includes(d.permission) &&
      (!selfScoped || selfDatasets.includes(d.id)),
  );
}
export function changePercent(
  current: number,
  previous: number | null,
): number | null {
  return previous === null || previous === 0
    ? null
    : ((current - previous) / previous) * 100;
}
export function displayName(value: string | null | undefined): string {
  const cleaned = value
    ?.trim()
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (
    !cleaned ||
    /^(not recorded|n\/a|none|null|unknown|undefined|\*+)$/i.test(cleaned)
  )
    return "Not recorded";
  if (/^(fct|abuja|fct abuja|federal capital territory)$/i.test(cleaned))
    return "FCT";
  return cleaned
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\b(kyb|nin|bvn|pue|api|sms|fct)\b/gi, (word) =>
      word.toUpperCase(),
    );
}
export function mergePoints(rows: ReportPoint[], state = false): ReportPoint[] {
  const values = new Map<string, number>();
  for (const row of rows) {
    const name = displayName(
      state ? row.name?.trim().replace(/\s+state$/i, "") : row.name,
    );
    values.set(name, (values.get(name) ?? 0) + Number(row.value));
  }
  return [...values]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}
export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
