# Palm Springs content import

PS-01 uses the existing PostgreSQL catalogue, website-content publishing and managed gallery. The source JSON/WebP files are import inputs; public requests read persisted records, not a second runtime dataset. Keep the original PDF and membership crop outside public assets.

Stable venture ID/slug: palm-springs. Content family: venture:palm-springs. Canonical route: /#projects/palm-springs. The source manifest is manifest.json.

### B5-04 location embed update

`content.json` contains the exact replacement Google Maps embed supplied on 14 December 2026. New imports use this default. For an existing local installation, check `node --env-file=.env.server server/update-palm-map.ts --database radiant_terra`, then add `--apply` to update only the current published map through the existing CMS save/review/publish mechanism. The command is repeatable, advances the normal public cache generation once, retains publication history, and refuses to overwrite an unfinished Palm Springs draft. It does not import or reset other venture data. Deployment remains a separate release action.

Development setup was applied to radiant_integration_review_b3bbd35fb73cfe63 using .env.i2-14-review and is served at http://127.0.0.1:5190/. Migrations include 13 (venture-content.sql). From the repository root, using the existing development environment:

~~~powershell
& 'D:\DevTools\nodejs\node.exe' --env-file=.env.i2-14-review server/migrate.ts
& 'D:\DevTools\nodejs\node.exe' --env-file=.env.i2-14-review server/import-palm-springs.ts --database radiant_integration_review_b3bbd35fb73cfe63
~~~

The explicit database name must match the active connection. Import runs in one transaction, refuses conflicting Palm Springs identities, reuses existing published content and seed-key media, and never resets plots or campaigns. Existing Admin/Marketing accounts receive this venture's gallery assignment. No passwords are changed. If existing content is not published, resolve it in the normal content workspace rather than overwriting operator edits with the import.

Admin: Administration → Marketing → Website content / Venture photographs. Marketing: Website content / Venture photographs in assigned workspace navigation. Use the normal draft/preview/publish controls for later content changes and the existing gallery controls for media.

This documentation does not deploy UAT or production. For the complete source review, browser evidence and Prompt 2/3 integration notes, see verification/palm-springs/REPORT.md from the repository root.

## Follow-up: numbered inventory (12 December 2026)

The owner subsequently requested all Palm Springs plots to be Available and selectable. The reviewed 714 × 1280 numbered layout now has 339 schematic parcel mappings in `src/data/palmSpringsPlan.ts`. The explicit `server/import-palm-inventory.ts --database radiant_terra --apply` development import creates missing PS-001–PS-339 records without resetting existing records or changing campaigns. Run with no `--apply` for a check; `--refresh-layout` is reserved for reviewed mapping updates. Repeated imports preserve later staff availability changes.

Individual measurements were not supplied: area, dimensions, facing and road width remain unrecorded. Availability is based on the owner's instruction, not the image's colours. Selection and booking-request navigation are enabled; final booking remains disabled. The original image remains available beside the clear vector plot-number overlay. See `verification/palm-layout/REPORT.md`.
