import type { ReportFilters } from "./catalog";

const DAY = 86_400_000;
export class ReportInputError extends Error {}
/** Reuse the displayed report's creation cutoff in subsequent downloads. */
export function reportInstant(value: string | null, now = new Date()) {
  if (!value) return now;
  const instant = new Date(value);
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
    !Number.isFinite(instant.getTime()) ||
    instant > now
  )
    throw new ReportInputError(
      "Invalid report cutoff. Refresh the report and retry.",
    );
  return instant;
}
export function dayInLagos(date: Date) {
  return new Date(date.getTime() + 3_600_000).toISOString().slice(0, 10);
}
function parseDay(day: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    throw new ReportInputError("Use valid start and end dates.");
  const date = new Date(`${day}T00:00:00+01:00`);
  if (!Number.isFinite(date.getTime()) || dayInLagos(date) !== day)
    throw new ReportInputError("Use valid start and end dates.");
  return date;
}
export function resolvePeriod(filters: ReportFilters, now = new Date()) {
  if (!["30d", "90d", "12m", "all", "custom"].includes(filters.preset))
    throw new ReportInputError("Unknown reporting period.");
  if (!["day", "week", "month"].includes(filters.bucket))
    throw new ReportInputError("Unknown time interval.");
  const today = parseDay(dayInLagos(now));
  let start: Date | null = null;
  let end = now;
  if (filters.preset === "custom") {
    start = parseDay(filters.start);
    const inclusiveEnd = parseDay(filters.end);
    if (inclusiveEnd < start || start > now)
      throw new ReportInputError(
        "Choose a start date before the end date and today.",
      );
    end = new Date(Math.min(inclusiveEnd.getTime() + DAY, now.getTime()));
    if (end.getTime() - start.getTime() > 3660 * DAY)
      throw new ReportInputError(
        "Choose a reporting range of ten years or less.",
      );
  } else if (filters.preset !== "all") {
    const days =
      filters.preset === "30d" ? 30 : filters.preset === "90d" ? 90 : 365;
    start = new Date(today.getTime() - (days - 1) * DAY);
  }
  const previousEnd = start;
  const previousStart = start
    ? new Date(start.getTime() - (end.getTime() - start.getTime()))
    : null;
  return { start, end, previousStart, previousEnd };
}
export function fillTrend(
  rows: { date: string; value: number }[],
  start: Date,
  end: Date,
  bucket: ReportFilters["bucket"],
) {
  const values = new Map(rows.map((row) => [row.date, Number(row.value)]));
  const cursor = new Date(`${dayInLagos(start)}T00:00:00Z`);
  if (bucket === "month") cursor.setUTCDate(1);
  if (bucket === "week")
    cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() + 6) % 7));
  const lastDay = dayInLagos(new Date(end.getTime() - 1));
  const points: { date: string; label: string; value: number }[] = [];
  for (
    let i = 0;
    i < 4000 && cursor.toISOString().slice(0, 10) <= lastDay;
    i++
  ) {
    const date = cursor.toISOString().slice(0, 10);
    // Bins are creation counts in stored records, not observations of an external process.
    points.push({
      date,
      label: cursor.toLocaleDateString("en-GB", {
        day: bucket === "month" ? undefined : "numeric",
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }),
      value: values.get(date) ?? 0,
    });
    if (bucket === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + (bucket === "week" ? 7 : 1));
  }
  return points;
}
