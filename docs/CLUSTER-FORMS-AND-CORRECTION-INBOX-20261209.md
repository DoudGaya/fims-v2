# FIMS v3 — complete cluster forms and correction inbox

9 December 2026

| Change | Where to find it |
| --- | --- |
| Complete cluster creation | **Clusters → Create cluster**. Includes the name, description, active status, parent, operational State/LGA/Ward/Polling unit and landmark, plus coordinator contact, personal, residential and bank fields. Optional information is labelled. |
| Prefilled cluster editing | **Cluster → Edit cluster**. Reads the nested `cluster` API response correctly and loads all saved profile and placement values. Inactive status and dates are retained. Profile and placement changes save atomically; stale profile edits are rejected. |
| Subcluster creation | **Clusters & subclusters → Add subcluster** opens the same complete form with the parent selected. **Use parent coordinator** explicitly copies the saved coordinator profile; a separate coordinator can also be entered. |
| Cluster agents | **Cluster → View cluster agents** or **Agents (count)**. Record tabs appear above analytics. Includes contacts, posting locations, activity and account state, with a subcluster scope and current-postings filter. Captures/programme membership remain distinct from current assignments. Open an agent profile to manage its cluster postings with agent-update permission. |
| Mobile correction inbox | The home screen shows **My corrections** immediately after login, with the assigned pending count, up to three recent returned records, reasons and direct links. Refreshes on screen focus/app resume. Offline copies are identified and failures never report a false zero or block the main home screen. |
| Central admin correction workflow | **Corrections** (`/corrections`) opens awaiting-review submissions, with counts for returned records and approved corrections. Includes farmer/farm/household filters, agent names, response explanations, reviewer names and the review panel. Approved proposals stay inspectable. Other proposed edits and audit history remain in a second view. `/corrections/enrollments` remains available. |

The correction queue refreshes after review actions, on browser focus, and once per minute while visible. Selecting a record opens its review panel and scrolls it into view. Only approved scalar/photo changes update the source capture. Normal reports read those saved source records; correction responses and outcomes are reviewed on the Corrections routes.

## Data and deployment

No schema migration is needed for this patch. No production data or credentials were changed during implementation. Tests use guarded fictional loopback staging records, with external integrations disabled.

Deploy the web update through the existing Git workflow, then distribute the updated mobile binary. The prior photo-correction release added a native image-manipulation dependency, so a fresh signed APK/AAB remains the complete mobile delivery path. This patch does not change server addresses, authentication headers or offline sync APIs.

## Verification

- Full profile create/load/edit round trip, including optional personal/bank fields, date, inactive status and operational placement.
- Authentication, stale-edit rejection, transactional rollback for invalid locations and hierarchy cycles, and independently captured subcluster coordinator details.
- Assigned mobile summary counts compared with database counts; no proposal/image bodies in queue responses.
- Web return → mobile response → admin awaiting-review queue → approval → approved queue and updated source values.
- Existing authenticated correction, household-farm, replay safety and Excel/CSV/branded PDF regression checks.
- Browser checks of saved prefilled values, saving a fictional edit, complete subcluster form/coordinator copy, visible agent roster/count and approved responses on `/corrections`.
- Web production build, mobile TypeScript, six mobile test groups and Android JavaScript export. Physical-device validation and signed mobile distribution remain separate release steps.

The location hierarchy preserves explicit recorded geography. Neither a lead's home address nor historical capture contributions silently establish an operational cluster placement or agent posting.
