# FIMS dashboard and reporting

The authenticated workspace now has three entry points: `/dashboard` for a compact operational overview, `/analytics` for dataset exploration, and `/reports` for a configurable report. The implementation follows the hierarchy, spacing, typography and restrained colour principles described in [Refactoring UI](https://refactoringui.com/). The selected OKLCH primary is retained, with mineral surfaces and teal emphasis in light and dark themes.

## Reporting coverage

Six primary datasets are farmers, farms, mobile agent accounts, households, business stakeholders and clusters. Additional datasets cover certificates, surveys, survey responses, corrections, communications, business applications, partnership agreements, outreach plans, users and administrative requests.

The dataset catalog is in `lib/reporting/catalog.ts`; source expressions are in `lib/reporting/service.ts`. The endpoint is `GET /api/reporting`. There are no schema migrations or background jobs.

## Definitions and limitations

- All-record totals count currently stored records before the selected end date. Period counts additionally apply the selected start date. These are creation counts, not a reconstructed historical balance.
- Dates are grouped in `Africa/Lagos`. Custom end dates are inclusive; queries use an exclusive next-day boundary. A reporting end date cannot include time after the current instant.
- Comparisons use the immediately preceding interval of equal elapsed duration. A zero baseline displays no prior-period records instead of an infinite percentage. First/last chart bins can be partial.
- Status and category breakdowns describe **current** attributes of the selected creation cohort. No status-change history or causal attribution is claimed.
- Agents are mobile-role `User` accounts, including accounts without an `Agent` profile. Account activation is reported separately from recruitment status. Geographic assignment uses assigned state, then profile state.
- Farm hectares sum positive recorded `farmSize` values. Missing, zero and negative sizes are separately counted as unmeasured/nonpositive. Area is not inferred from `farmArea`, polygons or yield fields.
- Farmer farm/certificate coverage uses actual relations rather than cached counters. These reads use uncorrelated membership sets to avoid a per-farmer scan of the farms table.
- Household residents, children and commercial customers are sums of the stored capture fields. PUE adopters count households with `hasPUE` enabled, not unique people.
- Cluster geography is the lead's state. This does not assert that every member farm is in that state.
- Communications count send operations. Summed recipient counts are attempted contacts across operations, not unique recipients or independently verified delivery.
- State filtering is available only for datasets with defensible single-state attribution. Other types are labelled unavailable in a state-filtered overview; their individual reports require All states.
- Names differing only in case/whitespace are merged. State suffixes and FCT aliases are normalised. Unknown and missing categories remain visible. Quality checks can overlap; no invented integrity score is assigned.
- Empty time bins mean no matching stored record creations. Database failures produce an unavailable/error state, not sample figures or fabricated zeroes.

## Access, exports and saved views

Reporting requires dashboard or analytics access plus each dataset's read permission, checked server-side against current permission assignments. Agent roles are limited to supported datasets and records attributed to their user ID. The endpoint returns aggregates only, without personal identity, contact, password, document or banking fields. Responses are private and not shared-cacheable. Values are parameterised; SQL identifiers and dataset expressions are defined in source.

CSV exports contain the selected scope, timestamps, summary, exact trend values, full category breakdowns, metrics and checks. Spreadsheet formula prefixes and quotes are escaped. CSV generation is local to the browser. Print/PDF uses the browser's print dialogue. Reports exclude unavailable sections explicitly.

Saved views contain filters and a dataset selection, are scoped to the signed-in account's browser storage, and do not store report data or share a view with other accounts. They are not scheduled reports.

## Query execution

A complete dataset report is one PostgreSQL statement, giving its summary, chart, distributions and quality checks a consistent statement snapshot. Overview summaries are combined into one UNION ALL query; a partial schema failure falls back to individual availability checks. A transient connection failure is retried once. No user input is interpolated as SQL syntax.

## Verification

Run `npm run test:reporting` for date boundaries, timezone bins, normalisation, access filtering and CSV escaping. Run `npm run check:reporting` for read-only live query reconciliation across every dataset using the configured database. Live checks assert that trend, primary and secondary breakdown totals equal the period count and that exception numerators stay within their denominator. The integration check does not create or change records.

Run `npx tsc --noEmit --incremental false`, targeted ESLint and `npm run build` for application validation. Browser checks should cover dataset switching, applied filters, zero/empty records, quality views, CSV download, report generation, mobile navigation and both themes.
