# CCSA FIMS · Cluster, correction and household farm update

> Update · 9 December 2026: Production database prerequisites are now applied and verified. Application publication remains with the owner. See [deployment handover](DEPLOYMENT-HANDOVER-20261209.md) for completed checks and the Git push command.

Prepared 8 December 2026 for Abdulrahman Dauda Gaya, CTO, CCSA, Cosmopolitan University Abuja.

This is a deployment candidate. Production records and accounts have not been changed by this implementation. The live site was inspected: the hierarchy page exists, but its database-readiness check disables structured editing. Deploy the database prerequisites and application together to enable it.

## Where to find the changes

The links below identify the production destinations **after deployment**. They do not imply that the release is already live.

| Feature | Navigation and steps |
| --- | --- |
| Parent clusters and nested subclusters | [Clusters → Structure](https://fims.cosmopolitan.edu.ng/clusters/structure). Choose **Create cluster** for a parent, or **Add subcluster** beside a parent. Further subclusters can have their own children. |
| Operational cluster location | [Create cluster](https://fims.cosmopolitan.edu.ng/clusters/create) now opens the same hierarchy workflow. Enter State → Local government → Ward → Polling unit and a location description/landmark. Lead contact details remain separate. **Edit location** updates an existing cluster's placement. |
| Agent postings | Open an agent profile → **Cluster assignments**. Select the parent or subcluster, operational location and posting dates. End old postings rather than changing capture history. |
| Location filters | Households, farmers, farms, agents' advanced filters and operational reports use linked searchable location lists. Changing a parent clears its children. Forms validate the hierarchy on the server. Configured master locations are supplemented by the existing capture catalogue where master rows are missing. |
| Management rejection | Open any farmer, farm or household profile → **Record review & corrections** → **Return this record for correction**. Select fields, explain the issue and assign an active agent. The default is the original capturing agent. |
| Correction queue | [Corrections → Enrollment corrections](https://fims.cosmopolitan.edu.ng/corrections/enrollments). Filter farmer/farm/household and status. Select **Awaiting review** to compare current and proposed values and approve or return them again. Existing proposed-edit and audit screens remain linked. |
| Agent corrections | In ccsa-mobile, open **Profile → My corrections**, the corrections module, or the corrections action in the household list. Open the assigned record, correct/verify its fields, explain the changes, save a draft if offline, then submit when connected. |
| Household farms | Open a household profile → **Household farms → Add farm**. Use the same crop, location, area, soil, GPS and boundary details as farmer farm capture. Management can link an existing farm ID when the same physical farm is already registered to a farmer. |
| Household farms on mobile | Open household details → **Add household farm**. Captures save locally before upload. If the household is still offline, it syncs first. Failed local captures remain visible and can be reopened for editing from the household's farm section. Open a synced farm to inspect its full details, recorded boundary and location. |
| Reporting | [Reports → Operations](https://fims.cosmopolitan.edu.ng/reports/operations): select household captures, farmer enrolments or farm captures, date range, frequency, location and cluster. Use selected export fields with Excel/CSV/PDF. Household farm ownership is included in farm reports, asset reports, cluster totals and GIS. |
| CTO access | `tools/deployment/cto-access.ts` prepares the exact requested institutional account as `super_admin`. It preserves existing credentials and uses institutional Google sign-in for a new account. Deployment must also add the resulting user ID to the bulk-export allowlist. |

## Review behaviour

1. Returning a record creates or updates a review case attached to the existing record ID. It does not delete the capture or change its original agent/date.
2. The assigned agent can edit capture fields and submit a proposal. Ownership, IDs, dates and administrative verification flags are not agent-editable.
3. The proposal stays separate until management approves it. Record and review versions are checked; stale submissions and intervening source edits require a refresh and another review.
4. Household member and animal totals are derived from their component counts. Changing a household phone or NIN clears its previous verification flag. A farmer NIN correction resets identity status and revokes active certificates so management can reissue accurate documents.
5. Audit events retain rejection reasons, assignment, proposals, reviewer and revisions. Legacy direct-edit routes cannot bypass an active returned-record review.
6. Review cues flag missing GPS, broad Nigeria-extent/accuracy issues and differences from a posting active at capture time. They support human review; they do not prove a polling-unit boundary violation or automatically relocate/reject a record.
7. Counts of original captures remain counts of stored records. A rejection, retry, proposal or approval is not an extra enrolment. Farmer counts and farm counts remain distinct: a farmer can have zero or several farms.

Required new capture checks cover core identity/contact fields, complete Nigerian phone numbers, valid location parents and usable GPS; farms additionally require a positive area, primary crop, ownership and season. Optional capture fields remain optional. Invalid uploads return a useful error while mobile drafts remain available. The API base URL, Firebase bearer-token protocol and existing farmer endpoints are retained.

## Deployment sequence

1. Check out the source revisions named in the release manifest and apply the source deltas. Preserve environment configuration. Do not copy staging settings, databases, exported bundles or test account passwords to production.
2. Take and verify a current database backup. Inspect the production target before executing any schema change. Schedule the cutover so all backend instances understand nullable farmer ownership before household-only farms can be created.
3. Apply missing SQL files, in order, with errors stopping execution:
   - `prisma/changes/20261205_cluster_hierarchy.sql`
   - `prisma/changes/20261208_household_program.sql`
   - `prisma/changes/20261208_asset_prices.sql`
   - `prisma/changes/20261208_enrollment_review_household_farms.sql`
4. Install the locked dependencies and regenerate Prisma. Build and release the FIMS backend/web application. The schema upgrade preserves existing farmers, farms, households and programme links. It does not create fictional farmer records for households.
5. Prepare the CTO account using `npx tsx tools/deployment/cto-access.ts`. Review its dry run. To apply the account explicitly requested by the administrator, set `FIMS_CTO_ACCESS_ACK=confirmed-20261208`, set a private `FIMS_AUDIT_DIR`, and rerun with `--apply`. Google SSO must be configured. No password, email or SMS is generated by this tool.
6. Apply the previously confirmed Rislan/Gafar access policy with the existing `tools/deployment/account-policy.ts` dry-run/apply process if still outstanding. Preserve the CTO account. Configure `FIMS_BULK_EXPORT_ALLOWLIST` with the approved reporting account IDs, including the CTO ID printed by its provisioning tool. Gafar's operations account must not be allowlisted. The previous policy tool's reporter-only suggestion must not overwrite the CTO addition.
7. Release the updated ccsa-mobile Android client **after** the backend. Existing authentication and endpoint configuration remain in place. Do not clear application storage or pending queues during the upgrade.
8. Complete signed-in production smoke checks: create a real approved test subcluster, verify location parents, inspect FundCo totals, return/resubmit/approve a designated record, capture/link a designated household farm, reconcile preview and selected-field exports, verify CTO access and Gafar export denial. Use authorised test records; local fictional fixtures must never be seeded into production.

## Validation and practical limits

Validation uses the isolated loopback PostgreSQL database and application; no production mutation was required. The test suite covers review ownership/access, rejected field whitelists, invalid capture values, stale revisions and source changes, audit history, capture-count preservation, cluster hierarchy, farm ownership, farm retry IDs, existing farm linking, GIS, record exports and asset Excel/CSV/PDF. Browser checks confirmed the cluster controls, correction queue and household farm form. Mobile checks cover transport contracts, retained failures, parent-first household sync, editable offline farm drafts and account ownership.

The full production build passed compilation, TypeScript and page-data collection. Ten isolated database/domain check groups and five authenticated API check groups passed. Android export, mobile TypeScript and the transport/offline tests passed. The source package records these results in its manifest. An Android JavaScript bundle verifies compilation; a signed-in physical-device run and signed APK/AAB release are separate deployment acceptance steps. Production smoke checks and CTO activation remain pending until rollout.

## Recovery

If a migration fails, its transaction rolls back; retain the backup and diagnose before retrying. Keep the additive schema during an application recovery. Once household-only farms exist, an old application that assumes every farm has a farmer is **not** a compatible rollback target. Prefer a forward fix or a known compatible build. Never restore an old database over new captures without an explicitly approved recovery plan. Review/capture history and pending mobile drafts must be preserved.
