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

Aggregate downloads now support CSV, native Excel (.xlsx) and branded PDF. All three use `summaryDocument`, projecting the exact loaded values, full distributions and quality numerators/denominators into one common model. Quality rates use two decimal places, increasing to four below 0.1%; a nonzero rate below 0.0001% is labelled `<0.0001%`. An empty denominator is "Not applicable", never 0%. For example 1/54,627 is 0.0018% and 354/54,627 is 0.65% in the UI and every format. Only generated sections enter the report's totals; unavailable sections are listed explicitly.

In Reports, use **Export individual records** to choose one of the 16 permitted datasets, select fields and download Excel, CSV or PDF. The selected reporting period and state constrain every exported row. Agents are a join-date cohort, with performance activity measured over that same period. Exports use the displayed creation cutoff; Refresh advances it. Current attributes and relations can still change after loading; the cutoff does not reconstruct historical edits or deleted records.

In Agents, use **Export report**. The **Name, email & performance** preset contains exactly those three fields. Custom selection includes numeric performance counts, a measure/unit and the five activity types. Registry search, recruitment/access, assignment, role, cluster and activity-date filters apply to downloads; selected-row export further intersects that scope. Activity dates apply to actual farmers, households, responses, corrections and business records, with inclusive WAT end dates. No profile counter is used as a performance substitute. The default activity range is all recorded history through the loaded cutoff.

Agent list, details and exports share `getAgentPerformance`. Household agents count linked households, farmer/field agents linked farmers, survey agents submitted responses, correction agents submitted corrections, and business agents created stakeholders. Related counts are fetched together; an unavailable query fails explicitly instead of returning a fabricated zero. Agent registry and analytics reads bypass their former five-minute cache. Export row selection and activity counts run in a repeatable-read transaction.

PDFs contain the CCSA logo, institution name, scope, generation time in WAT, repeating headings and page numbers. Wide selections continue in horizontal sections with the first column repeated. Excel preserves numeric cells, exact fractional rates, phone strings and filterable headers. CSV quotes and formula prefixes are escaped; choose Excel when preserving leading zeros in Excel is important. Exports are limited to 5,000 PDF rows and 100,000 Excel/CSV rows. Exceeding the limit returns a refinement error; no partial file is silently produced.

`GET /api/reporting/records/export` enforces current reporting access, dataset permission and agent row scope. `GET /api/agents/export` enforces current agent read permission. Both whitelist fields, use parameterised values and return private, uncached responses. Passwords, tokens and banking details are excluded from the field catalog. Both accept `columns` (comma-separated field keys) and `format=csv|xlsx|pdf`.

Saved views contain filters and a dataset selection, are scoped to the signed-in account's browser storage, and do not store report data or share a view with other accounts. They are not scheduled reports.

## Query execution

A complete dataset report is one PostgreSQL statement, giving its summary, chart, distributions and quality checks a consistent statement snapshot. Overview summaries are combined into one UNION ALL query; a partial schema failure falls back to individual availability checks. A transient connection failure is retried once. No user input is interpolated as SQL syntax.

## Verification

Run `npm run test:reporting` for date boundaries, timezone bins, normalisation, access filtering and CSV escaping. Run `npm run check:reporting` for read-only live query reconciliation across every dataset using the configured database. Live checks assert that trend, primary and secondary breakdown totals equal the period count and that exception numerators stay within their denominator. The integration check does not create or change records.

Run `npx tsc --noEmit --incremental false`, targeted ESLint and `npm run build` for application validation. Browser checks should cover dataset switching, applied filters, zero/empty records, quality views, CSV download, report generation, mobile navigation and both themes.

## Reporting export regression checks — 30 November 2026

- `npm run test:reporting-exports`: role-specific performance, inclusive WAT activity dates, invalid fields/cutoffs, nonzero quality precision, formula-safe CSV, typed Excel cells, retained final rows and multi-page PDF fixtures.
- `npm run check:reporting-exports`: read-only independent source counts, all selected-field expressions across 16 datasets, report/export row reconciliation, every household agent's actual captures, state/self scope and rejected overflow. No live identities are written to fixture files or printed.
- Live reconciliation passed across all 16 datasets. The 66 household agents' counts matched independent grouped household records. Totals are live and can increase as field capture continues.
- `npm run check:reporting-quality`: independently queries every configured exception numerator and denominator, including missing profiles, locations and coordinates, overdue corrections and failed sends. Also verifies FCT aliases.
- Synthetic PDF fixtures are rendered and visually reviewed for branding, repeated headers, page breaks and quality percentages. A signed-in local browser walkthrough requires a valid local admin session; automated checks do not bypass sign-in.
