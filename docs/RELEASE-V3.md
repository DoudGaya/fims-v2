# FIMS v3 release

This release contains the shared workspace redesign, reporting across sixteen record types, registry improvements, public pages and SEO, certificate and dwelling documents, authentication feedback, and connected farm/farmer GIS views.

The branded user walkthrough is `docs/releases/FIMS v3 Release Note.docx`, by Abdulrahman Dauda Gaya, CTO, CCSA, Cosmopolitan University Abuja. It contains nineteen chapters and twenty-one pages.

## Deployment scope

Deploy this release to the existing linked `fims-v2` Vercel project as a Preview deployment for staging. Keep the production alias unchanged until production rollout is explicitly confirmed. No database migration, seed, password reset, record mutation, message send or integration-access grant is required for this UI release.

Local environment files, private keys, generated build output, review fixtures, tests and internal documentation are excluded from the Vercel source upload. Configure credentials through the platform environment settings.

## Verification

The release unit checks cover reporting periods and access, registry filters, credentials, SEO, initial permission rendering, printable documents, GIS geometry and full map-style validation. The latest production build passed. Previous read-only integration checks reconciled reporting and GIS queries with the configured database, and live resource checks verified map tiles and font CORS responses.

Before sign-off, verify the deployed environment's public origin and authentication callback, provider configuration, signed-in access for representative roles, GIS interaction, reports and downloads, and certificate/dwelling public verification. The current Vercel CLI session must have access to the existing project. A local build does not establish that these deployment checks have passed.

See `docs/UI-ROLLOUT.md` and `docs/REPORTING.md` for detailed implementation scope and metric definitions.
