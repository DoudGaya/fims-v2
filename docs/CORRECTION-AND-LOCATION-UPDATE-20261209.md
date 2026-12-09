# FIMS v3 — location, corrections and cluster agents

9 December 2026

## What changed and where to find it

| Request | Implementation | Where to find it |
| --- | --- | --- |
| Use saved locations and fix filter positioning | Searchable State → Local government → Ward → Polling unit dropdowns. Changing a parent clears its children. The master tables and existing capture catalogue are merged without dropping children of duplicate legacy names. Farmer filters now use a responsive grid. | Farmers, households and the other screens using the shared location controls. |
| Select missing correction fields automatically | A new correction request starts with suggested missing or invalid fields selected. Optional information is labelled as a review cue. Use **Required gaps & tasks**, **Select suggested fields** or **Clear selection** to refine it. Zero counts and false values remain valid. | A farmer, farm or household record → **Record review & corrections** → **Return this record for correction**. |
| Request a missing farmer farm | **Capture a farm** is suggested when no farm is linked. The assigned agent can capture a complete farm for that specific request, sync it, and resubmit. Management can inspect the linked farm evidence before approval. | Farmer record correction request; mobile **My corrections** → **Capture farmer’s farm**. |
| List cluster agents | New searchable **Agents** tab, with contacts, current posting, account state and farmer/household capture counts. Includes a **Current postings only** filter and respects **Include subclusters**. Current postings, recorded cluster tags, programme membership and capture contributions have separate labels. | Clusters → select a cluster → **Agents**. Requires cluster-read and agent-read permissions. |
| Correct house-front capture | **House front capture**, **Household head photo** and **Farmer photo** can be requested. Agents can capture/upload replacements; management sees photo previews before approving. Device-only file paths and unsupported image formats are rejected. | Household/farmer record correction request; web or mobile correction editor. |

## Data and API behaviour

- This patch needs **no additional database migration**. It uses the existing enrollment review, farm and cluster-assignment schema.
- No production records, assignments, credentials or database schema were changed while implementing and testing this patch.
- Returning a record does not delete it or change its capturing owner. Scalar and photo corrections remain proposals until management approval.
- Farm capture creates a real linked farm through the normal capture API. Approval verifies that evidence; acknowledgement retries remain idempotent. Delegated access ends when the correction is resubmitted or closed, while retries of an already saved capture can still receive its acknowledgement.
- A historical capture does not prove an agent's current posting. The roster preserves that distinction instead of silently assigning agents to clusters.
- Existing mobile API addresses, authentication headers and offline household/farm sync behaviour are retained. A failed local cache write does not turn a successful server response into an API failure.

## Deployment

1. Deploy the web commit through the existing Git/Vercel workflow. No `db push`, reset, seed or new SQL migration is required for this patch. The earlier migration handover still applies to environments that have not received that release.
2. Build and distribute the updated mobile app after the web release. `expo-image-manipulator` is added for bounded correction-photo preparation; use a fresh signed APK/AAB to include the native module. The client has a guarded fallback for supported small images when that module is unavailable, but the complete mobile release should use a new binary.
3. Verify the deployed site using an account with the appropriate permissions: location dropdowns; suggested fields; a missing-farm correction; cluster **Agents**; and a house-front-photo proposal/approval.

Web push command (run after reviewing the local commit):

```powershell
git -C C:\projects\ccsa-deploy\fims-v2 push origin main
```

Mobile build commands are in `ccsa-mobile/package.json` (`build:apk` or `build:aab`). A web Git push does not publish the mobile binary.

## Verification

All write tests run against fictional data in the guarded loopback staging database (`127.0.0.1:55432/fims_stage`) and application (`127.0.0.1:3012`). Production integration settings are disabled by the staging runner.

- New unit checks cover suggested missing/invalid fields, valid zero counts, farm tasks and bounded image validation.
- New domain tests cover delegated farm capture, actual linked evidence, ownership/history preservation, approval-only photo replacement, cluster roster deduplication, descendant scopes and duplicate location parents.
- New authenticated API checks cover roster access controls, web/mobile correction lifecycle, photos, queue payloads and affected screens.
- Existing correction/capture/reporting/GIS regression groups and web/mobile API checks cover Excel, CSV and branded PDF exports, replay safety and unchanged validation boundaries.
- Mobile tests cover API transport, draft/cache handling, household validation, parent-first farm sync and successful responses despite cache failures.
- Browser checks cover hierarchy search and keyboard selection, parent resets, filter alignment, named agent assignment, suggestion controls, persistent correction form selection and the cluster roster.

Type checks, the production web build and the Android JavaScript export are recorded in the local release evidence. Physical-device camera/gallery interaction and the final signed native build must be verified on the distributed mobile binary.

Private test settings, logs, fixtures and export bundles remain outside the Git repositories under the local `audit-tools` directory. They are not deployment inputs.
