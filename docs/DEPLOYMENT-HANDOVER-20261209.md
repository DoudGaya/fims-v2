# FIMS database migration and deployment handover

9 December 2026 · CCSA, Cosmopolitan University Abuja

The production database prerequisites are applied and verified. The owner will publish the application through Git; this database-only rollout did not push to GitHub or deploy through Vercel.

## Database changes completed

The following files were rehearsed against a protected recovery copy, rolled back successfully, then applied together to the live public schema in one transaction:

| Migration | Result |
| --- | --- |
| `20261205_cluster_hierarchy.sql` | Cluster placement, nested subclusters, agent postings and household attribution tables are available. |
| `20261208_household_program.sql` | FundCo programme configured; 4,053 agent household captures attributed without replacing existing links. |
| `20261208_asset_prices.sql` | Configurable price profiles available. The table is empty; valuation stays unpriced until approved values are entered. |
| `20261208_enrollment_review_household_farms.sql` | Enrollment review queue and household farm ownership columns, indexes and constraints are available. |

All original stored values and record IDs across the 52 original public tables matched the frozen recovery copy after migration, including photo fields and capture history. Newly inserted programme attribution and audit records are additional records.

| Record type | Preserved records |
| --- | ---: |
| Farmers | 64,085 |
| Farms | 43,430 |
| Households | 4,053 |
| Clusters | 12 |

Post-migration checks found zero ownerless farms, zero broken farmer or household ownership links, and zero unattributed agent households. The 12 existing clusters have placement rows; their operational locations still require verified location entry rather than copying personal lead addresses. The review queue is initially empty.

## Recovery evidence

A restricted recovery schema contains complete copies of all 52 original tables. Stored-value checks passed before rehearsal, after rehearsal, after transaction rollback and after the live migration. Private manifests, checksums and migration results are retained under `audit-tools/production-rollout-20261208`, outside both application repositories.

This recovery copy is in the same production PostgreSQL database. It is not an independent off-site backup. The interrupted download attempts are incomplete archives and must not be treated as verified restore archives. Keep the server recovery copy until an independent backup and post-deployment acceptance are confirmed; it occupies additional database storage. Restore selected records only through a reviewed recovery plan that preserves newer captures.

## Publish the web application

The tested application release is committed locally as `4ad7c07`. The documentation handover is committed separately. From PowerShell:

```powershell
git -C C:\projects\ccsa-deploy\fims-v2 push origin main
```

The connected Vercel project builds the pushed commit. Its build runs Prisma client generation and Next.js compilation; it does not rerun these SQL changes. The database migration step is already complete. Preserve the existing production environment configuration.

After Vercel reports Ready, verify these paths while signed in:

| Feature | Where to find it |
| --- | --- |
| Subclusters and operational location | [Clusters → Structure](https://fims.cosmopolitan.edu.ng/clusters/structure). Create a cluster, add a subcluster or edit its State → LGA → Ward → Polling unit and description. |
| Agent postings | Agent profile → Cluster assignments. Choose a parent or subcluster and posting dates. |
| Linked location filters | Farmers, farms, households, agents' advanced filters and operational reports. |
| Return and correct captures | Farmer, farm or household profile → Record review & corrections; [Corrections → Enrollment corrections](https://fims.cosmopolitan.edu.ng/corrections/enrollments). |
| Household farm capture | Household profile → Household farms → Add farm; link an existing farm where the physical farm is already registered. |
| Activity reports and selected exports | [Reports → Operations](https://fims.cosmopolitan.edu.ng/reports/operations). Choose dates, frequency, location, cluster and exported columns; compare preview and Excel/CSV/PDF. |

The existing landing page, authentication provider endpoint and supplied dwelling verification URL returned HTTP 200 after the migration. Signed-in acceptance of the new application screens follows publication. Use designated real review/capture records for management acceptance.

## Access and mobile release scope

The requested CTO account already exists as `super_admin`. This database-only rollout preserved account credentials and permission assignments. The separately approved Rislan/Gafar access-policy change has not been applied in this rollout; its existing dry-run/apply tool is `tools/deployment/account-policy.ts`. Confirm the approved production `FIMS_BULK_EXPORT_ALLOWLIST` when completing that access rollout; database migrations do not change Vercel environment variables.

Mobile source changes are committed locally as `49912ac`. Automated TypeScript, transport/offline tests and the Android JavaScript bundle passed in release preparation. Publish the backend first, then distribute the signed mobile build. Physical-device acceptance and APK/AAB distribution remain separate steps. The pre-existing mobile `.env` and `.gitignore` edits remain outside this commit.

Once household-only farms have been captured, use a compatible application build for recovery: older code that requires a farmer on every farm is not a compatible rollback target.
