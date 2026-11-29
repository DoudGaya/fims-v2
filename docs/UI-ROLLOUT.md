# FIMS workspace UI rollout

The authenticated workspace now shares semantic light/dark colours, typography, cards, form controls, badges, tables, and page spacing. Shared patterns live in `components/workspace` and `app/workspace.css`.

The largest changes are in Agents, Clusters and Farms. Their registries prioritise records, use compact summaries, provide column controls and pagination, apply filter drafts together, and sort on the server. Query helpers in `lib/registry-query.ts` are shared with agent CSV export. Superseded reads are cancelled. Existing creation, update, delete-request, messaging, assignment and access workflows remain in place.

Agent recruitment and account access are separate. Activity dates affect farmer registration counts only; that scope is stated in the UI. Farm area and average size use positive recorded sizes. Cluster summary totals remain global when the list is filtered. The placeholder integrity percentage and nonfunctional cluster actions have been removed.

The design foundations also cover farmer/household details, agri-business pipeline and stakeholder details, certificates, communications, corrections, surveys, users, roles, requests, profile and settings. Programme summaries are compact. Eight long create/edit forms have links to their named sections. Public marketing/application pages keep their separate layout.

Run `npx tsx tests/registry.test.ts` for query contracts and `npx tsx tests/registry.integration.ts` for read-only live database checks. The latter validates representative farm searches, combined state scope, ordering, pagination, cluster status and agent role/access filters; it does not create or modify records.

Run `npx tsc --noEmit --incremental false`, ESLint and `npm run build` for application checks. Run `npx tsx tests/permission-initial-render.test.tsx` for the first-render authorization regression: authenticated permissions must be available immediately, while missing and anonymous permissions remain denied.

## Browser review

The resumed review covered desktop registries and forms, plus a 390 CSS-pixel phone viewport. Checks covered Agents, Clusters, Farms, Farmers, Households, Certificates, Surveys, Corrections, Agri-businesses, Users, Settings, API Keys and Communications. Representative cluster/farm details and agent/farm/cluster/farmer registration forms were also checked. Search empty/reset states, farm state filtering, optional columns, section anchors and mobile drawer navigation were exercised. Long tables stay inside their own horizontal scroll containers.

The review found and fixed three issues: development did not include the newly imported workspace stylesheet until it was explicitly imported by the root layout; a broad cell rule overrode description width limits; and effect-derived permissions caused authorized direct form visits to redirect during initialization. Permissions now derive synchronously from the current session with the same role and permission rules.

These are layout/navigation smoke checks; record-changing actions were not submitted. No deployment or database migration is part of this change. Reviewed screenshots are saved under `../ui-proposals/fims-v2/implemented` relative to the repository.

## Public pages and registry documents

The certificate registry now uses the shared primary for its filters and download actions. Remaining bright-blue primary actions in farmer and agent forms also use the shared colour. Public navigation, footer, the FIMS overview, partner landing page and sign-in screen have been simplified; public access/application pages use the common palette.

Certificate and dwelling verification share an accessible, responsive layout. Addresses separate the captured street address, LGA/state, ward and polling unit. Adjacent duplicate address fragments are removed for display only. Missing information is labelled explicitly. Public phone/NIN values are masked, and certificate status/expiry are checked separately from farmer registration status. Registration does not imply intervention approval.

The farmer PDF has wrapped fields, address continuation pages and farm boundary appendices. The dwelling slip has an A4 print layout, a prominent dwelling reference and a local QR code. Neither template invents missing farm, identity or address details, simulated signatures or cryptographic certification. QR destinations use the public request origin, including forwarded hosts/protocols. Stored records and identifiers are unchanged.

Run `npx tsx tests/registry-documents.test.ts` for missing-data, address, escaping, identifier and QR destination checks, plus printable sample fixtures. Desktop dwelling verification and the actual one-page A4 dwelling print output were visually reviewed. Sample certificate PDFs cover a sparse record, a long address and a farm appendix. Mobile browser review of the new public pages was interrupted; responsive rules are implemented but should not be counted as an additional completed mobile smoke check.

## Sign-in and public SEO

Credentials authentication distinguishes an unavailable database/permission service from invalid credentials. Email lookup ignores case and surrounding spaces; passwords remain exact. Existing inactive-account and agent restrictions remain enforced after password verification. Service errors return allowlisted codes and safe messages. Explicit sign-in after an error no longer clears the newly authenticated session. The local callback is configured for the running port 3010 in the ignored local environment file; no account or password was changed.

The FIMS landing page restores the earlier blue-to-teal gradient and detailed programme-integrity, field-validation, geospatial and API sections within the clean layout. Unverified precision, comparative-accuracy and uptime claims are not published.

`lib/seo.ts` defines eight public canonical pages, unique titles/descriptions, Open Graph/Twitter metadata and organization/website structured data. Set `NEXT_PUBLIC_SITE_URL` to the public production origin if it differs from `https://fims.cosmopolitan.edu.ng`; local or malformed origins fall back to the existing public domain. The sitemap contains public pages only. Root metadata defaults to noindex, public pages explicitly opt in, and API/authentication/verification documents also receive noindex HTTP headers. Visible FAQ content and its JSON-LD use the same source. The branded social preview is generated at 1200 by 630 pixels.

Run `npx tsx tests/credential-auth.test.ts`, `npx tsx tests/seo.test.ts` and `npx tsx tests/seo.integration.ts`. The last checks actual served HTML, canonical URLs, social metadata, sitemap, robots rules, private-page headers and the PNG response. `npx tsx tests/auth-service.integration.ts` performs a read-only connection check and does not inspect passwords. A live HTTP credentials test rejected a nonexistent test account; a real user's password was not requested or tested.

Implementation references: [Next.js metadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata), [Google noindex guidance](https://developers.google.com/search/docs/crawling-indexing/block-indexing), and [Google structured-data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies). Search Console verification/submission and production deployment are separate from this local implementation.

## Shared GIS maps and blank-map regression

Farm and farmer GIS pages use the same map/list/details workspace and map renderer as farm profile previews. Mapping counts refer to the loaded page; matching totals come from the registry query. Registered farmer locations, recorded farm boundaries and location-only farm records remain distinct. The endpoint limits each page to 500 records. Map viewport controls filter the loaded page, rather than fetching every registry record. Analysis labels distinguish climate proxies and modelled air temperature from satellite measurements.

The blank-map report revealed invalid nested zoom expressions that prevented MapLibre from accepting the entire style. Both opacity expressions now put zoom at the outer interpolation level. The configured cluster font also returned 404; the renderer now uses an available Noto Sans glyph stack. Basemap controls and record sources initialize when the style loads, independently of imagery requests. Style, imagery, label, record and analysis-overlay failures have separate messages. Retrying keeps the selected basemap.

Run `npx tsx tests/gis.test.ts` for geometry/query/analysis contracts and `npx tsx tests/gis-map-style.test.ts` for full MapLibre style validation across all four basemaps and error classification. `npx tsx tests/gis.integration.ts` reconciles registry counts, pagination, filters and linked ownership with read-only database queries. `npx tsx tests/gis.http.integration.ts` checks anonymous endpoint rejection. `npx tsx tests/gis-map-resources.integration.ts` checks the actual configured raster tiles and glyph resource for HTTP success, usable content and browser CORS headers; it needs network access. These checks do not claim a completed interactive WebGL browser review.
