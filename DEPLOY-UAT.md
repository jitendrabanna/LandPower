# Latest Land Power UAT release

The UAT helper is `scripts/deploy-uat.py`. It accepts an exact 40-character Git commit and runs on appserver1 as root. It checks the currently deployed baseline, downloads that exact commit, runs `npm ci --include=dev` and `npm run check` with `NODE_ENV=production`, then briefly stops only `radiant-terra-uat.service`.

This release applies additive schema migrations through version 17. The transaction fingerprints every pre-existing table's original columns and rolls back if those records change. Existing credentials and `/etc/radiant-terra-uat/runtime.env` are reused. No new UAT backup, database reset or development-database copy is performed.

Palm Springs is stored in the database, so a code-only deployment is insufficient. The helper adds the reviewed published page, nine brochure illustrations and missing PS-001–PS-339 plot records. Repeated imports preserve existing content edits and plot statuses. Existing River Oaks gallery metadata and image bytes are checked before and after deployment. Conflicting identities or unpublished Palm Springs content stop deployment instead of replacing operator work.

Only missing Palm Springs parcels start Available, following the owner's instruction. Unrecorded measurements remain unrecorded. Final booking remains unavailable. This helper does not activate membership campaigns, update account contacts, enable provider integrations or send messages.

The helper verifies the running release directory, local/public release manifests, built assets, existing River Oaks gallery, Palm Springs page, 339 plots and nine images. Failure restores the previous application release; successfully committed additive migrations/content remain. Logs are written under `/var/log/radiant-terra-uat-deploy-*.log` without printing credentials.

## Contact-batch operator inputs

The optional, separately authorised `server/update-contacts.ts` tool now reads its four contact values from a private environment file rather than embedding personal contacts in Git:

- `CONTACT_BATCH_ADMIN_EMAIL`
- `CONTACT_BATCH_ADMIN_MOBILE`
- `CONTACT_BATCH_SHARED_EMAIL`
- `CONTACT_BATCH_SHARED_MOBILE`

Load the private file with a second `--env-file` argument when deliberately running that tool. The UAT deployment does not run it. Existing stored contacts remain unchanged, and tests use reserved fictional contacts.

## Verification

Development validation includes the full application/database suites, a clean source build, mocked service recovery checks, a disposable-database migration rehearsal and a disposable-database Palm Springs import/repeat-preservation rehearsal. Browser checks should verify the Palm Springs section menu on desktop/mobile, a selected plot, gallery preview and the existing customer/staff sign-in paths.
