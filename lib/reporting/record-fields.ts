import type { DatasetId } from "./catalog";
import type { ExportColumn } from "./export-model";
const text = (key: string, label: string): ExportColumn => ({
  key,
  label,
  kind: "text",
});
const number = (key: string, label: string): ExportColumn => ({
  key,
  label,
  kind: "number",
});
const date = (key: string, label = "Created (WAT)"): ExportColumn => ({
  key,
  label,
  kind: "date",
});
const bool = (key: string, label: string): ExportColumn => ({
  key,
  label,
  kind: "boolean",
});
export const RECORD_FIELDS: Record<DatasetId, ExportColumn[]> = {
  agents: [
    text("name", "Agent name"),
    text("email", "Email"),
    text("performance", "Performance"),
    number("performanceCount", "Performance count"),
    text("performanceUnit", "Performance measure"),
    text("role", "Agent role"),
    text("phone", "Phone"),
    text("state", "Assignment state"),
    text("lga", "Assignment LGA"),
    text("status", "Recruitment status"),
    bool("isActive", "Account enabled"),
    number("farmerCount", "Farmers registered"),
    number("householdCount", "Households captured"),
    number("surveyCount", "Survey responses"),
    number("correctionCount", "Corrections submitted"),
    number("businessCount", "Agri-businesses registered"),
    date("recordedAt", "Joined (WAT)"),
    text("id", "Agent ID"),
  ],
  farmers: [
    text("name", "Farmer name"),
    text("phone", "Phone"),
    text("email", "Email"),
    text("state", "State"),
    text("lga", "LGA"),
    text("status", "Registration status"),
    text("cluster", "Cluster"),
    number("farmCount", "Linked farms"),
    date("recordedAt", "Registered (WAT)"),
    text("id", "Farmer ID"),
  ],
  farms: [
    text("id", "Farm ID"),
    text("farmerName", "Farm owner"),
    text("farmerId", "Linked farmer ID"),
    text("householdId", "Linked household ID"),
    text("houseNumber", "Household number"),
    text("capturedById", "Capturing agent ID"),
    text("crop", "Primary enterprise"),
    number("hectares", "Recorded hectares"),
    text("state", "State"),
    text("ownership", "Ownership"),
    date("recordedAt", "Registered (WAT)"),
  ],
  households: [
    text("houseNumber", "House number"),
    text("name", "Head of household"),
    text("phone", "Phone"),
    text("state", "State"),
    text("lga", "LGA"),
    text("ward", "Ward"),
    number("members", "Members"),
    number("children", "Children"),
    number("wives", "Wives"),
    number("otherDependents", "Other dependants"),
    text("pollingUnit", "Polling unit"),
    number("smallRuminants", "Small ruminants"),
    number("largeRuminants", "Large ruminants"),
    number("equines", "Equines"),
    number("birds", "Birds"),
    number("totalAnimals", "Stored total animals"),
    bool("hasPUE", "PUE adopter"),
    text("status", "Intervention status"),
    date("recordedAt", "Captured (WAT)"),
    text("id", "Record ID"),
  ],
  businesses: [
    text("name", "Business name"),
    text("contactName", "Contact name"),
    text("email", "Email"),
    text("phone", "Phone"),
    text("type", "Business type"),
    text("state", "State"),
    text("status", "Status"),
    text("kyb", "KYB status"),
    date("recordedAt"),
    text("id", "Record ID"),
  ],
  clusters: [
    text("name", "Cluster"),
    text("leadName", "Cluster lead"),
    text("email", "Lead email"),
    text("state", "Lead state"),
    text("lga", "Lead LGA"),
    bool("isActive", "Active"),
    number("farmerCount", "Assigned farmers"),
    number("householdCount", "Households including subclusters"),
    date("recordedAt"),
    text("id", "Cluster ID"),
  ],
  certificates: [
    text("reference", "Certificate reference"),
    text("farmerName", "Farmer"),
    text("status", "Status"),
    date("recordedAt", "Issued (WAT)"),
    date("expiryAt", "Expires (WAT)"),
    text("id", "Record ID"),
  ],
  surveys: [
    text("title", "Survey"),
    bool("isActive", "Active"),
    number("questionCount", "Questions"),
    number("responseCount", "Responses"),
    date("publishedAt", "Published (WAT)"),
    date("recordedAt"),
    text("id", "Survey ID"),
  ],
  responses: [
    text("survey", "Survey"),
    text("farmerName", "Farmer"),
    text("submitter", "Submitted by"),
    date("recordedAt", "Completed (WAT)"),
    text("id", "Response ID"),
  ],
  corrections: [
    text("farmerName", "Farmer"),
    text("type", "Correction type"),
    text("status", "Decision"),
    text("submitter", "Submitted by"),
    date("recordedAt", "Submitted (WAT)"),
    date("reviewedAt", "Reviewed (WAT)"),
    text("id", "Correction ID"),
  ],
  communications: [
    text("subject", "Subject"),
    text("channel", "Channel"),
    text("recipientType", "Recipient type"),
    number("recipientCount", "Attempted contacts"),
    text("status", "Send result"),
    date("recordedAt", "Sent (WAT)"),
    text("id", "Operation ID"),
  ],
  applications: [
    text("title", "Application"),
    text("business", "Business"),
    text("type", "Application type"),
    text("status", "Stage"),
    number("farmerReach", "Expected farmer reach"),
    date("recordedAt"),
    text("id", "Application ID"),
  ],
  agreements: [
    text("title", "Agreement"),
    text("business", "Business"),
    text("type", "Agreement type"),
    text("status", "Stage"),
    date("startAt", "Starts (WAT)"),
    date("endAt", "Ends (WAT)"),
    date("recordedAt"),
    text("id", "Agreement ID"),
  ],
  outreach: [
    text("title", "Outreach plan"),
    text("status", "Stage"),
    date("scheduledAt", "Scheduled (WAT)"),
    date("recordedAt"),
    text("id", "Plan ID"),
  ],
  users: [
    text("name", "Name"),
    text("email", "Email"),
    text("phone", "Phone"),
    text("role", "Role"),
    bool("isActive", "Enabled"),
    bool("isVerified", "Verified"),
    date("lastLogin", "Last login (WAT)"),
    date("recordedAt"),
    text("id", "User ID"),
  ],
  requests: [
    text("type", "Request type"),
    text("status", "Decision"),
    date("recordedAt"),
    text("id", "Request ID"),
  ],
};
export function selectedFields(dataset: DatasetId, requested: string | null) {
  const available = RECORD_FIELDS[dataset];
  const keys =
    requested === null
      ? available
          .slice(0, dataset === "agents" ? 3 : 6)
          .map((field) => field.key)
      : requested
          .split(",")
          .map((key) => key.trim())
          .filter(Boolean);
  if (
    !keys.length ||
    keys.length > 30 ||
    keys.some((key) => !available.some((field) => field.key === key)) ||
    new Set(keys).size !== keys.length
  )
    throw new Error("Select valid, distinct report fields.");
  return keys.map((key) => available.find((field) => field.key === key)!);
}
