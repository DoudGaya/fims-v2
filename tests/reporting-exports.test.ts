import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  activityPeriod,
  performanceForRole,
} from "../lib/reporting/agent-metrics";
import { rateLabel, rateNumberFormat } from "../lib/reporting/rates";
import {
  documentCsv,
  summaryDocument,
  type ExportDocument,
} from "../lib/reporting/export-model";
import { renderPdf, renderXlsx } from "../lib/reporting/formats";
import { selectedFields } from "../lib/reporting/record-fields";
import { reportInstant } from "../lib/reporting/periods";
import type {
  DatasetReport,
  ReportingResponse,
} from "../lib/reporting/catalog";

async function main() {
  const now = new Date("2026-11-30T12:00:00Z");
  assert.equal(
    reportInstant(now.toISOString(), now).toISOString(),
    now.toISOString(),
  );
  assert.throws(() => reportInstant("2026-12-01T12:00:00Z", now));
  assert.throws(() => reportInstant("invalid", now));
  const period = activityPeriod(
    new URLSearchParams({ startDate: "2026-11-01", endDate: "2026-11-02" }),
    now,
  );
  assert.equal(period.start!.toISOString(), "2026-10-31T23:00:00.000Z");
  assert.equal(period.end.toISOString(), "2026-11-02T23:00:00.000Z");
  assert.throws(() =>
    activityPeriod(new URLSearchParams({ startDate: "2026-02-30" }), now),
  );
  assert.throws(() =>
    activityPeriod(
      new URLSearchParams({ startDate: "2026-11-02", endDate: "2026-11-01" }),
      now,
    ),
  );
  const counts = {
    farmerCount: 2,
    householdCount: 79,
    surveyCount: 4,
    correctionCount: 5,
    businessCount: 6,
  };
  for (const [role, count] of [
    ["agent", 2],
    ["field_agent", 2],
    ["household_agent", 79],
    ["survey_agent", 4],
    ["data_correction_agent", 5],
    ["agri_business_agent", 6],
  ] as const)
    assert.equal(performanceForRole(role, counts).performanceCount, count);
  assert.equal(rateLabel(1, 54627), "0.0018%");
  assert.equal(rateLabel(354, 54627), "0.65%");
  assert.equal(rateLabel(0, 0), "Not applicable");
  assert.equal(rateLabel(1, 1e9), "<0.0001%");
  assert.deepEqual(
    selectedFields("agents", null).map((c) => c.key),
    ["name", "email", "performance"],
  );
  assert.throws(() => selectedFields("agents", "name,password"));
  assert.throws(() => selectedFields("agents", "name,name"));
  assert.throws(() => selectedFields("agents", ""));
  const report = {
    id: "households",
    label: "Households",
    total: 54627,
    period: 54627,
    previous: 0,
    latest: now.toISOString(),
    trend: [{ date: "2026-11-01", label: "Nov", value: 54627 }],
    breakdownLabel: "Intervention status",
    breakdown: [{ name: "Captured", value: 54627 }],
    secondaryLabel: "Network connectivity",
    secondary: [{ name: "4G", value: 54627 }],
    geography: [],
    checks: [
      { label: "No cluster assigned", affected: 1, total: 54627 },
      { label: "Invalid coordinates", affected: 354, total: 54627 },
    ],
    metrics: [],
    timeBasis: "Capture date",
    geographyBasis: null,
  } as unknown as DatasetReport;
  const response = {
    generatedAt: now.toISOString(),
    summaries: [{ id: "farmers", label: "Excluded dataset", total: 999 }],
    report,
    datasets: ["households"],
    filters: { preset: "all", start: "", end: "", state: "", bucket: "month" },
    scoped: false,
  } as ReportingResponse;
  const summary = summaryDocument(response, [report]),
    csv = documentCsv(summary);
  assert.ok(csv.includes("0.0018%") && csv.includes("0.65%"));
  assert.ok(!csv.includes("Excluded dataset"));
  const quality = summary.tables.find((t) => t.title.endsWith("data quality"))!;
  assert.equal(quality.rows[0].percentage, 1 / 54627);
  assert.equal(
    quality.numberFormats!.percentage[0],
    rateNumberFormat(1, 54627),
  );
  const doc: ExportDocument = {
    title: "Agent performance report",
    generatedAt: now.toISOString(),
    scope: [
      "Synthetic QA records; no live personal information",
      "Activity: all recorded history (Africa/Lagos)",
    ],
    tables: [
      {
        title: "Agent performance",
        columns: [
          ...selectedFields("agents", null),
          { key: "phone", label: "Phone", kind: "text" },
          {
            key: "performanceCount",
            label: "Performance count",
            kind: "number",
          },
        ],
        rows: Array.from({ length: 82 }, (_, i) => ({
          name: i === 0 ? '=FORMULA, "Example"' : `Example Agent ${i + 1}`,
          email: `sample-${i + 1}@example.test`,
          performance: `${i === 0 ? 79 : i} households`,
          phone: "08001234567",
          performanceCount: i === 0 ? 79 : i,
        })),
      },
    ],
  };
  const csvRows = documentCsv(doc, true).split("\r\n");
  assert.equal(csvRows.length, 83);
  assert.ok(csvRows[1].startsWith("\"'=FORMULA"));
  assert.ok(csvRows[1].includes("79 households"));
  const logo = new Uint8Array(await readFile("public/ccsa-logo.png"));
  const bytes = await renderXlsx(doc, logo);
  const excel = await import("exceljs"),
    Workbook = excel.default?.Workbook || excel.Workbook;
  const book = new Workbook();
  await book.xlsx.load(bytes.buffer as ArrayBuffer);
  const sheet = book.worksheets[0],
    header = sheet
      .getRows(1, sheet.rowCount)!
      .find((row) => row.getCell(1).value === "Agent name")!;
  assert.equal(
    sheet.getCell(header.number + 1, 1).value,
    '=FORMULA, "Example"',
  );
  assert.equal(
    sheet.getCell(header.number + 1, 1).type,
    3,
    "Text must not become a formula",
  );
  assert.equal(sheet.getCell(header.number + 1, 4).value, "08001234567");
  assert.equal(sheet.getCell(header.number + 1, 5).value, 79);
  assert.equal(
    sheet.getCell(header.number + 82, 5).value,
    81,
    "Last row must survive XLSX generation",
  );
  const output = ".next/reporting-qa";
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/records.pdf`, await renderPdf(doc, logo));
  await writeFile(`${output}/summary.pdf`, await renderPdf(summary, logo));
  await writeFile(
    `${output}/wide.pdf`,
    await renderPdf(
      {
        ...doc,
        tables: [
          {
            title: "Selected agent fields",
            columns: selectedFields("agents", null).concat(
              Array.from({ length: 12 }, (_, i) => ({
                key: `extra${i}`,
                label: `Additional field ${i + 1}`,
              })),
            ),
            rows: [
              Object.fromEntries([
                ...Object.entries(doc.tables[0].rows[1]),
                ...Array.from({ length: 12 }, (_, i) => [
                  `extra${i}`,
                  `Complete value in column ${i + 1}`,
                ]),
              ]),
            ],
          },
        ],
      },
      logo,
    ),
  );
  await writeFile(`${output}/records.xlsx`, bytes);
  const qualityBook = new Workbook();
  await qualityBook.xlsx.load(
    (await renderXlsx(summary, logo)).buffer as ArrayBuffer,
  );
  const qualitySheet = qualityBook.worksheets.find((sheet) =>
    sheet.name.includes("data quality"),
  )!;
  const qualityHeader = qualitySheet
    .getRows(1, qualitySheet.rowCount)!
    .find((row) => row.getCell(1).value === "Quality check")!;
  assert.equal(
    qualitySheet.getCell(qualityHeader.number + 1, 4).value,
    1 / 54627,
  );
  assert.equal(
    qualitySheet.getCell(qualityHeader.number + 1, 4).numFmt,
    "0.0000%",
  );
  assert.equal(
    qualitySheet.getCell(qualityHeader.number + 2, 4).numFmt,
    "0.00%",
  );
  console.log(
    "Export checks passed: role counts, WAT boundaries, field whitelist, exact rates, CSV escaping, XLSX typed values and PDF fixtures.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
