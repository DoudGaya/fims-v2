import { ReportInputError } from "./periods";

export type AgentPerformance = {
  farmerCount: number;
  householdCount: number;
  surveyCount: number;
  correctionCount: number;
  businessCount: number;
  performanceCount: number;
  performanceUnit: string;
};
export function activityPeriod(params: URLSearchParams, now = new Date()) {
  const parse = (value: string | null) => {
    if (!value) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new ReportInputError("Use valid activity dates.");
    const date = new Date(`${value}T00:00:00+01:00`);
    if (
      !Number.isFinite(date.getTime()) ||
      new Date(date.getTime() + 3600000).toISOString().slice(0, 10) !== value
    )
      throw new ReportInputError("Use valid activity dates.");
    return date;
  };
  const start = parse(params.get("startDate")),
    lastDay = parse(params.get("endDate"));
  if (start && lastDay && start > lastDay)
    throw new ReportInputError(
      "Activity start date must precede the end date.",
    );
  const end = lastDay
    ? new Date(Math.min(lastDay.getTime() + 86400000, now.getTime()))
    : now;
  return { start, end };
}
export function performanceForRole(
  role: string,
  counts: Partial<AgentPerformance>,
): AgentPerformance {
  const values = {
    farmerCount: 0,
    householdCount: 0,
    surveyCount: 0,
    correctionCount: 0,
    businessCount: 0,
    ...counts,
  };
  const metric =
    role === "household_agent"
      ? ["householdCount", "households"]
      : role === "survey_agent"
        ? ["surveyCount", "survey responses"]
        : role === "data_correction_agent"
          ? ["correctionCount", "corrections submitted"]
          : role === "agri_business_agent"
            ? ["businessCount", "agri-businesses"]
            : ["farmerCount", "farmers"];
  return {
    ...values,
    performanceCount: values[metric[0] as keyof typeof values] as number,
    performanceUnit: metric[1],
  };
}
