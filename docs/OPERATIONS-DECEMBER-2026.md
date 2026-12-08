# FIMS operational reporting update — 5 December 2026

## Reports prepared for review

Three Excel workbooks were produced from a consistent, read-only FIMS source snapshot at **5 December 2026, 15:18 WAT**. Activity covers **6 November–5 December 2026**, with the final day partial. Files are in the workspace output directory, outside the application repository; source extracts and rendering logs are in the private audit directory. Neither contains deployment assets.

| Deliverable | Snapshot result |
| --- | --- |
| Agent household activity | 66 accounts, 60 with captures, 3,484 households, every calendar day included |
| Coordinator posting comparison | 33 posting rows; 31 unique phone matches; two identities require review |
| Phone review | 1,340 unique households; 1,309 share phone entries; 37 have invalid formats; categories overlap |
| Household/livestock review | 55 source records flagged for verification |
| Farmer/farm reconciliation | 64,085 farmers; 37,116 with linked farms; 26,969 without; 43,430 farms; zero orphans |

The source continued receiving captures after this snapshot. Re-running a current portal report will therefore show newer totals. Days worked means distinct WAT creation dates with at least one saved household, not attendance, hours worked or an entitlement to payment. Offline sync time is not counted as a second capture. Current assignments are not evidence of historical postings. Questionable source values are preserved, with capturing-agent and household/location identifiers for verification. The workbooks were recalculated, reopened, checked for formula errors, independently reconciled and visually reviewed across all 15 sheets.

## Implemented application changes

- `/reports/operations`: daily agent summary/matrix, location filters, cluster scope, agent sorting, selectable export columns, Excel/CSV/branded PDF, reusable phone and numeric-validation reports. A read-only coordinator-list comparison accepts four tab-separated columns: name, phone, LGA and village. It identifies conflicting/name-only matches without applying them to accounts.
- Reporting frequency labels: hourly, daily, weekly (Monday), fortnightly (14 days anchored Monday 5 January 1970), monthly, quarterly, every four months (January/May/September), annually. All bins use Africa/Lagos. Large interval counts are rejected instead of silently truncated.
- `/clusters/structure`: nested parent/subcluster tree, separate operational geography and descriptions. The cluster lead's address remains contact data. Cycles, missing parents and depths beyond 30 are rejected. Multiple agent postings include ward/polling unit, dates, primary status and history.
- Cluster details: descendant farmer/farm/hectare totals, explicitly attributed household composition, animal groups, children/wives/dependant bands, reported providers and network classes. Provider selections may overlap. Household programmes are distinct from farmer membership. FundCo uses the explicitly confirmed programme ownership rule described below; other historical households without verified links remain visibly unattributed.
- Household directory: state/LGA/ward/polling-unit filtering and sorting, numeric minimum/maximum API filters, filtered summary totals, animal groups in place of the commercial-customer emphasis. The UI exposes minimum children, wives and animals; the API additionally supports bounded members, cattle, goats, sheep and birds.
- Household details: composition arithmetic, species totals, provisional review cues, and an audited admin attribution form requiring field evidence.
- New mobile captures derive member and animal totals from component counts. Complete Nigerian local or +234 mobile numbers normalize to eleven digits; incomplete/invalid numbers are rejected per record. Existing queued records are retained. The app records individual sync failures without preventing successful records from syncing. Existing endpoints, Firebase authentication headers and API base configuration are unchanged.
- Bulk reporting downloads check current dataset export permissions and a configured account allowlist. Agent/record/summary/operational/household/cluster report exports are checked server-side and logged before response delivery. Successful and failed web credential attempts are audited without passwords or tokens. API mutation outcomes also record the authenticated actor, route template, resource ID where present, method and response status. Hierarchy, attribution, posting and price changes retain specific domain audit events.

Small ruminants are goats/sheep; cattle are large ruminants; horses/donkeys are equines; poultry are birds. Horses are not labelled ruminants. Statistical thresholds are review cues, not fraud findings. Defaults use the greater of a minimum floor and Q3 + 3 × IQR among positive values; the review workspace exposes editable thresholds.

## 8 December implementation completion

FundCo's previous zero was the **farmer membership count**, not a household count. Household capture records had no programme relation. The administrator confirmed that agent household enrolments belong to FundCo; this is the authority for the additive programme migration, rather than an inference from agents' personal/contact addresses.

- Cluster lists now show separate farmer and household counts. Cluster details open a searchable, paginated household tab, with matching analytics and a scoped registry link. Cluster exports include household counts across descendants.
- `household_programs` stores an enabled default programme. The migration initializes the existing unique `FundCo Ltd (Jigawa)` cluster and backfills unlinked, agent-owned households with an audit event. Existing explicit links are preserved. New captures use a matching posting within the programme tree or its default parent; changing an agent's later posting does not relabel old records. A transitional read path shows the confirmed FundCo cohort even before migration.
- Agent daily reports support **household captures, farmer enrolments and farm records**, each labelled separately, with zero days retained and matching selectable-field Excel/CSV/PDF output. Farm activity is attributed to the farmer's capturing agent because a separate farm surveyor is not stored. Provider/network filters apply to households and crop filters to farm activity.
- The coordinator-list comparison can preview and apply only unique phone-confirmed matches. Repeated imports skip the same posting. Unknown wards/polling units stay blank; village/source row are retained in the posting description. Assignments start at application time, not retrospectively. Two unresolved identities remain for human verification.
- `/reports/assets` provides household livestock estimates and a separate farmland/fertility dataset, with cluster/household scope, field selection and Excel/CSV/branded PDF. Complete estimates stay blank if a relevant category is unpriced; the priced portion is labelled separately. No prices are seeded. Land uses recorded hectares and recorded soil fields. There is no invented household-to-farmer join, laboratory fertility assessment, credit score, eligibility decision or lending limit.
- Settings-authorized administrators can save versioned NGN price profiles with source/approval authority and effective dates. Unapproved, expired or future profiles do not value records. Changed rates require a new profile so saved profile references remain inspectable.
- New mobile captures no longer preselect MTN or 4G. Unknown telecom/network values remain unrecorded. New provider values normalize to a common case; filters also recognize the older title-case values. Historical coverage is preserved as reported, not relabelled as measured.
- Complete Nigerian phone validation covers household captures, farmer enrolment and phone edits, agent creation/application/profile edits and cluster contacts. International equivalents normalize to local format; Firebase user creation receives E.164. Untouched legacy phone values can remain during unrelated edits and stay available in validation reports. Historical source values are not automatically rewritten from guesses.
- The confirmed named-account rollout gives Rislan explicit global web reporting/export access while preserving his database/mobile agent role. Gafar receives an operations role with no administration or export permissions; overlapping roles and direct grants are removed for that account. Existing web sessions refresh account status/role from the database. Bulk export in production fails closed without the configured account allowlist.
- Public agent profile updates require an agent-specific signed link valid for seven days, or an authorized web session. Existing unsigned links must be regenerated from the agent page. Link issuance sends no message automatically.

The 8 December live read-only reconciliation verified FundCo's insights and cluster-export count at **3,930 households, 13:07 WAT**, and its 6 November–5 December daily activity total at **3,549** against independent queries. A later all-dataset check reconciled 16 datasets and **3,921 linked household performance records at that check's cutoff**. These are changing live counts, not replacements for the frozen 5 December deliverables below.

A cutoff restricts record creation dates; it does not reconstruct historical values of a record edited later. Validation findings and indicative asset values must therefore be interpreted against the stated source cutoff and saved profile version.

## Deployment sequence

1. Restore authorized Vercel project/team access. The last hosted CLI check returned `Not authorized`; no hosted rollout has been performed in this run. Back up the target database and retain a verified independent administrator.
2. Rehearse on an isolated staging database. Apply these additive, re-runnable SQL files in order: `20261205_cluster_hierarchy.sql`, `20261208_household_program.sql`, `20261208_asset_prices.sql`. The programme migration refuses ambiguous FundCo cluster names and preserves existing explicit links. Review any explicit links outside FundCo instead of silently overwriting them.
3. Generate Prisma and build/deploy the web app using the existing server/Firebase configuration. Set `FIMS_BULK_EXPORT_ALLOWLIST` to the exact confirmed reporting account ID shown by the access-policy dry run. Missing/empty configuration denies production bulk export, including legacy role grants.
4. Run `tsx tools/deployment/account-policy.ts` without flags to inspect the exact account plan. It verifies the confirmed IDs/emails. For the approved rollout, set a private `FIMS_AUDIT_DIR`, set `FIMS_ACCOUNT_POLICY_ACK=confirmed-20261208`, then run the same script with `--apply`. It saves the previous role/membership rows before its transaction and refuses to remove the last independent administrator. It preserves Rislan's password, Firebase identity, mobile role and historical captures. No new password is set.
5. Set `FIMS_POSTING_FILE` to the reviewed private coordinator JSON (`rows` array), and `FIMS_POSTING_STATE=Jigawa`. Run `tsx tools/deployment/posting-list.ts` for the preview. Check confirmed matches and review exceptions; then set `FIMS_POSTINGS_ACK=confirmed-phone-matches-only` and run with `--apply`. The same import is available through the operations report UI. Do not invent parent links, wards or polling units missing from the source list.
6. Verify FundCo list/table/analytics/export totals, each daily activity measure, filtered phone/household exceptions, and the named accounts' actual browser sessions. Use `/reports/assets` with no profile to confirm values remain unpriced. Enter only approved rates through a new price profile.
7. Regenerate agent profile update links when required. Release the mobile change through the usual installation process and exercise an authenticated mixed-success offline batch and repeat sync on a device. Server-side authenticated staging tests already cover those paths; physical-device validation remains a separate rollout check.

No production database migration, account-policy change, posting import or deployment has been applied by this implementation run. The package includes guarded rollout scripts rather than partial production changes before the matching application is available.

## Validation

- Prisma schema validation, TypeScript checks, targeted ESLint and production build.
- Unit checks for WAT date boundaries, zero activity, identity conflicts, overlapping phone exceptions, arithmetic/taxonomy, phone formats, tree cycles, all eight frequencies, export permission/allowlist behavior, safe CSV and typed Excel/PDF exports.
- Independent read-only live SQL checks of every activity-row household count and active-day count, the location cohort and all eight frequency totals. Readiness was false on the existing database, verifying the pre-migration read path.
- Cross-dataset export reconciliation passed for all 16 configured record types using `npm run check:reporting-exports`, including independent counts, all selectable fields, state scope, agent activity and overflow refusal. Spreadsheet formula/style checks and source reconciliation passed separately for the frozen deliverables.
- Mobile type checks, existing UI/transport suites and a mixed-success household queue test use mocked writes. A physical device/emulator remains a release check; the server capture API has now also passed authenticated local staging tests using its existing development fixture token.

## Staging rehearsal completed

An isolated PostgreSQL 18 cluster runs on loopback port 55432, with an application preview at `http://127.0.0.1:3012/reports/operations`. All users, households, farms and postings in this preview are fictional. The runner sets every existing local environment key explicitly, disables external integrations and uses a separate `.next-staging` build cache; it does not change the normal `.env` files or production database.

The previous schema was recreated from the repository baseline. Legacy fixtures were seeded, then the real sign-in, report and mobile capture APIs were exercised before the migration. A PostgreSQL custom-format backup was taken, the additive SQL was applied twice successfully, and legacy field values/counts were verified unchanged. The backup was also restored successfully to a second disposable local database, where the original counts and absence of hierarchy tables were confirmed.

Twelve post-migration checks passed: real credential sign-in; anonymous/reader protection; legacy preservation; parent/subcluster creation and cycle rejection; multiple postings and one primary; capture attribution and repeat-sync identity; descendant rollups; filtered household totals; selected-field Excel/CSV/PDF; export denial; manual attribution; posting history and audit persistence. Follow-up checks passed for shared descendant scope and parent-cluster names in subcluster agent reports. Browser inspection verified responsive views and the include-subclusters switch changing both the farmer table and headline/analytics totals.

Rehearsal entry points are `tools/staging/run.mjs`, `tools/staging/seed.ts`, and `tests/operations.staging.ts` (`pre`, `post`, `verify`). The runner requires `FIMS_STAGE_SETTINGS` pointing to private JSON settings and refuses non-loopback database/app targets. Do not run fixture seed/write tests against production. Private settings, passwords, database directories, dumps and caches are excluded from the source release.

The hosted preview remains blocked by the linked Vercel project's current CLI session returning **Not authorized**. No production deployment, production migration, live posting rewrite or named-account export-policy change has been made. Restore authorized Vercel project/team access before continuing the hosted rollout; a hosted staging database must also be isolated from production before deployment.

## Remaining field/configuration decisions

Resolve the two posting identities; confirm cluster geography, named account/export policy and field corrections; approve the database/application rollout. The posting list contains LGA/village information, not a complete authoritative parent/subcluster hierarchy. Do not invent missing wards, polling units or parent links.

Configurable livestock/land prices, recorded fertility views, asset-review exports, failed-login audit and API mutation audit are implemented. Approved price values and a credit-assessment policy have not been supplied; prices remain unset and credit decisions are not automated. Country selection remains deferred, as agreed in the meeting.

## 8 December validation additions

The isolated loopback staging database passed both pre-programme and post-programme checks, repeated SQL application, preserved non-programme attribution, new capture defaults, stable sync identities, all three daily activity matrices, approved/unapproved price behavior, selected-field exports and denied exports. Additional checks passed for idempotent coordinator import, signed-profile-link protection and phone rejection, global reporter access with mobile role preserved, immediate loss of an operator's previous admin JWT privileges, and web/mobile audit actor attribution.

Browser inspection verified the asset review in both themes, a narrow mobile layout with contained horizontal table scrolling, and FundCo's populated household tab. Tests use fictional identities and rates; those rates and records are not shipped or applied to production.

Release evidence and private logs reside outside the application repository. Source packages exclude `.env` files, staging settings, credentials, database dumps, real posting lists and generated source extracts. API mutation auditing covers HTTP mutation outcomes; it does not claim to log every read, external Firebase sign-in, direct database edit or background job outside those handlers.
