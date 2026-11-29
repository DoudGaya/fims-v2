import { loadEnvConfig } from "@next/env";
import assert from "node:assert/strict";
import {
  REPORT_DATASETS,
  DEFAULT_REPORT_FILTERS,
} from "../lib/reporting/catalog";
import { getDatasetReport, getSummaries } from "../lib/reporting/service";
import prisma from "../lib/prisma";
loadEnvConfig(process.cwd());

async function main() {
  const failures: string[] = [];
  for (const d of REPORT_DATASETS) {
    try {
      const report = await getDatasetReport(
        d.id,
        DEFAULT_REPORT_FILTERS,
        { id: "reporting-readonly-check", role: "admin" },
        new Date(),
      );
      assert.equal(
        report.trend.reduce((n, p) => n + p.value, 0),
        report.period,
        `${d.id}: trend must reconcile`,
      );
      assert.equal(
        report.breakdown.reduce((n, p) => n + p.value, 0),
        report.period,
        `${d.id}: breakdown must reconcile`,
      );
      assert.equal(
        report.secondary.reduce((n, p) => n + p.value, 0),
        report.period,
        `${d.id}: secondary must reconcile`,
      );
      report.checks.forEach((c) =>
        assert.ok(
          c.affected >= 0 && c.affected <= c.total,
          `${d.id}: quality denominator`,
        ),
      );
      console.log(
        JSON.stringify({
          dataset: d.id,
          total: report.total,
          period: report.period,
          trendReconciled: true,
          categories: report.breakdown.length,
        }),
      );
    } catch (e) {
      failures.push(d.id);
      console.error(d.id, e instanceof Error ? e.message : "Unknown failure");
    }
  }
  const now = new Date();
  const summaries = await getSummaries(
    REPORT_DATASETS.map((d) => d.id),
    DEFAULT_REPORT_FILTERS,
    { id: "reporting-check", role: "admin" },
    now,
  );
  assert.equal(summaries.length, 16);
  assert.ok(
    summaries.every((s) => s.total !== null),
    "Combined overview must include every available dataset",
  );
  const scoped = await getDatasetReport(
    "farmers",
    DEFAULT_REPORT_FILTERS,
    { id: "reporting-readonly-nonexistent-user", role: "agent" },
    now,
  );
  assert.equal(scoped.total, 0, "An agent must not see unassigned records");
  const state = await getDatasetReport(
    "farmers",
    { ...DEFAULT_REPORT_FILTERS, state: "Jigawa" },
    { id: "reporting-check", role: "admin" },
    now,
  );
  assert.ok(
    state.geography.every((p) => p.name === "Jigawa"),
    "State filter must constrain the whole report",
  );
  assert.equal(
    state.trend.reduce((n, p) => n + p.value, 0),
    state.period,
  );
  const injected = await getDatasetReport(
    "farmers",
    { ...DEFAULT_REPORT_FILTERS, state: "' OR 1=1 --" },
    { id: "reporting-check", role: "admin" },
    now,
  );
  assert.equal(injected.total, 0, "Filter values must stay parameterised");
  const columns = await prisma.$queryRaw<
    { data_type: string }[]
  >`SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='farmers' AND column_name='createdAt'`;
  assert.equal(columns[0].data_type, "timestamp without time zone");
  const boundary = await prisma.$queryRaw<
    { day: string }[]
  >`SELECT TO_CHAR((TIMESTAMP '2026-10-31 23:30:00' AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD') AS day`;
  assert.equal(
    boundary[0].day,
    "2026-11-01",
    "UTC records must fall into the correct WAT day",
  );
  console.log(
    "Combined overview, row scope, state filters, parameterisation and WAT boundary checks passed.",
  );
  await prisma.$disconnect();
  assert.deepEqual(failures, [], "Every reporting dataset must be queryable");
}
main().catch(() => {
  process.exitCode = 1;
});
