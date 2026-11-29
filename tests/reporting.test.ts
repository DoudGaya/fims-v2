import assert from "node:assert/strict";
import {
  allowedDatasets,
  changePercent,
  csvCell,
  mergePoints,
  DEFAULT_REPORT_FILTERS,
} from "../lib/reporting/catalog";
import { resolvePeriod, fillTrend } from "../lib/reporting/periods";

const now = new Date("2026-11-27T12:00:00Z");
const p = resolvePeriod({ ...DEFAULT_REPORT_FILTERS, preset: "30d" }, now);
assert.equal(p.start?.toISOString(), "2026-10-28T23:00:00.000Z");
assert.equal(p.end.toISOString(), now.toISOString());
assert.equal(
  p.end.getTime() - p.start!.getTime(),
  p.previousEnd!.getTime() - p.previousStart!.getTime(),
);
const custom = resolvePeriod(
  {
    ...DEFAULT_REPORT_FILTERS,
    preset: "custom",
    start: "2026-10-01",
    end: "2026-10-31",
  },
  now,
);
assert.equal(custom.end.toISOString(), "2026-10-31T23:00:00.000Z");
assert.throws(() =>
  resolvePeriod(
    {
      ...DEFAULT_REPORT_FILTERS,
      preset: "custom",
      start: "2026-02-30",
      end: "2026-03-01",
    },
    now,
  ),
);
assert.throws(() =>
  resolvePeriod(
    {
      ...DEFAULT_REPORT_FILTERS,
      preset: "custom",
      start: "2026-12-01",
      end: "2026-12-03",
    },
    now,
  ),
);
assert.throws(() =>
  resolvePeriod(
    {
      ...DEFAULT_REPORT_FILTERS,
      preset: "custom",
      start: "2026-10-30",
      end: "2026-10-01",
    },
    now,
  ),
);
assert.equal(changePercent(12, 0), null);
assert.equal(changePercent(12, 10), 20);
assert.deepEqual(
  mergePoints(
    [
      { name: " jigawa ", value: 3 },
      { name: "Jigawa State", value: 4 },
      { name: "JIGAWA", value: 2 },
    ],
    true,
  ),
  [{ name: "Jigawa", value: 9 }],
);
assert.deepEqual(
  mergePoints([
    { name: "", value: 2 },
    { name: "unknown", value: 4 },
  ]),
  [{ name: "Not recorded", value: 6 }],
);
const trend = fillTrend(
  [{ date: "2026-10-01", value: 3 }],
  new Date("2026-09-30T23:00:00Z"),
  new Date("2026-11-27T12:00:00Z"),
  "month",
);
assert.deepEqual(
  trend.map((p) => p.value),
  [3, 0],
);
const bounded = fillTrend(
  [{ date: "2026-10-01", value: 2 }],
  custom.start!,
  custom.end,
  "month",
);
assert.equal(
  bounded.length,
  1,
  "An exclusive midnight end must not create an extra bin",
);
const access = allowedDatasets(
  ["dashboard.access", "farmers.read", "users.read", "farms.read"],
  "agent",
);
assert.deepEqual(
  access.map((d) => d.id),
  ["farmers", "farms"],
);
assert.equal(allowedDatasets(["dashboard.access"], "admin").length, 0);
assert.ok(csvCell('=HYPERLINK("bad")').startsWith("\"'"));
assert.ok(csvCell("  +SUM(1,2)").startsWith("\"'"));
assert.equal(csvCell('A,"B"'), '"A,""B"""');
console.log(
  "Reporting period, timezone, reconciliation, access and CSV safety tests passed.",
);
