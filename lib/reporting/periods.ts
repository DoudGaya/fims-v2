import { REPORT_FREQUENCIES,type ReportFilters } from "./catalog";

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
  if (!REPORT_FREQUENCIES.some(frequency=>frequency.id===filters.bucket))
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
  rows: { date: string; value: number }[], start: Date, end: Date, bucket: ReportFilters["bucket"],
) {
  const values = new Map(rows.map(row=>[row.date,Number(row.value)]));
  const cursor = new Date(start.getTime()+3_600_000);
  cursor.setUTCMinutes(0,0,0);
  if(bucket!=='hour')cursor.setUTCHours(0);
  if(bucket==='week')cursor.setUTCDate(cursor.getUTCDate()-((cursor.getUTCDay()+6)%7));
  if(bucket==='fortnight'){
    const anchor=Date.UTC(1970,0,5),step=14*DAY;
    cursor.setTime(anchor+Math.floor((cursor.getTime()-anchor)/step)*step);
  }
  if(['month','quarter','four_month','year'].includes(bucket))cursor.setUTCDate(1);
  if(bucket==='quarter')cursor.setUTCMonth(Math.floor(cursor.getUTCMonth()/3)*3);
  if(bucket==='four_month')cursor.setUTCMonth(Math.floor(cursor.getUTCMonth()/4)*4);
  if(bucket==='year')cursor.setUTCMonth(0);
  const last=new Date(end.getTime()-1+3_600_000);
  const points:{date:string;label:string;value:number}[]=[];
  while(cursor<=last){
    if(points.length>=4000)throw new ReportInputError('This frequency produces too many intervals. Select a shorter period or a wider frequency.');
    const date=bucket==='hour'?`${cursor.toISOString().slice(0,13)}:00:00+01:00`:cursor.toISOString().slice(0,10);
    const label=cursor.toLocaleDateString('en-GB',{day:['month','quarter','four_month','year'].includes(bucket)?undefined:'numeric',month:bucket==='year'?undefined:'short',year:'2-digit',timeZone:'UTC'})+(bucket==='hour'?` ${String(cursor.getUTCHours()).padStart(2,'0')}:00`:'');
    points.push({date,label,value:values.get(date)||0});
    if(bucket==='hour')cursor.setUTCHours(cursor.getUTCHours()+1);
    else if(bucket==='day')cursor.setUTCDate(cursor.getUTCDate()+1);
    else if(bucket==='week'||bucket==='fortnight')cursor.setUTCDate(cursor.getUTCDate()+(bucket==='week'?7:14));
    else cursor.setUTCMonth(cursor.getUTCMonth()+({month:1,quarter:3,four_month:4,year:12}[bucket]));
  }
  return points;
}
