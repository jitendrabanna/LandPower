# Radiant Terra — D13 + database booking extension

## I2-08 — Fast loading and subtle motion (11 December 2026)

The public opening view now loads independently of the gallery body, full photographs, chatbot panel and request form. A shared 300px near-view/demand loader retains mounted state and supports direct sections, keyboard focus and deliberate retries. The existing Maps loader and authoritative booking/request rules are preserved. Static production HTML/JS/CSS/SVG use negotiated gzip; new 960px/1920px villa derivatives preserve the originals. No API freshness, permissions or database schema were changed.

Only the villa image animates: 1–1.025 scale, 2.5 seconds each direction. Translated Pause/Resume controls work by keyboard. Manual pause survives overlay/visibility changes; reduced motion keeps the image static. Lower sections use a brief, once-only fade with normal visibility as the fallback. Gallery categories, plot selection/map viewport and pending request recovery retain their existing state and ownership.

Local production measurements: slower-mobile home LCP **10.98–17.11s before → 3.39–3.46s after**, with initial JS delivery **635.6kB → 161.7kB**. Direct venture CLS improved from **.520 → .036 desktop** and **.380 → .012 mobile**. These are local lab results with unthrottled CPU, not field Core Web Vitals or production-readiness claims. The slower-mobile LCP target remains unmet. A configured live Maps SDK and actual OS reduced-motion/hidden-tab transitions were not available for full browser verification; controlled preference changes and the usable map fallback were verified.

Validation passed: **727 application tests, 135 PostgreSQL tests, lint, TypeScript and build**. All 22 audited existing business-table fingerprints match. A fictional lost-response walkthrough recovered exactly one saved pickup request with its original English payload while the UI changed to Telugu. Original brand assets, documents, client/project information and **Developed by INOFICIA TECH PVT LTD** are preserved.

From `D:\Radiant Terra\radiant-terra-demo`, run `npm.cmd run server:start`; in a second terminal run `npm.cmd run dev -- --host 127.0.0.1 --port 5183`. Reuse existing listeners. Open [the local website](http://127.0.0.1:5183/#home). Use `npm.cmd run check` and `npm.cmd run test:access` for verification. The API is on 5283; the existing `.env.server` and PostgreSQL configuration are retained. No setup, provisioning or reset is needed for this increment.

[I2-08 report, loading summary, measurements, walkthrough and screenshots](verification/i2-08/REPORT.md) · [exact source/build checkpoint](verification/i2-08/checkpoint.json). No deployment or I2-09 work was performed. Earlier sections below retain their original increment-specific evidence.

## I2-06 — Guided assistant and Sales enquiries (11 December 2026)

One shared, lazy-loaded **Land Power Assistant** is available on public pages. It has exactly ten stable FAQ choices and a separate **Others** action. It opens only on request, retains the current answer/draft in memory across public navigation and close/reopen, and stays out of account/employee workspaces. The floating panel is a named non-modal region with Escape, focus return, a scrollable body and mobile viewport handling. Existing modal forms temporarily hide it.

Answers reuse public venture choices, the shared inventory/price/campaign projection and I2-03 reviewed phase facts. They never read a private workspace. Simulated prices/offers remain unavailable as commercial promises; missing content, no current offer and a failed read remain distinct. Current River Oaks Phase-II facts identify Ragolu/Srikakulam and its verified AP RERA reference; withheld layout approvals/maps/nearby claims remain withheld. The [report](verification/i2-06/REPORT.md) lists all ten questions and their sources.

**Others** requires question, name and international mobile; email is optional. **Request a Callback** permits an empty note and stores explicit callback intent. Topic follow-ups prefill an editable question. The forms use the I2-05 validator and `/api/enquiries`, preserving canonical Sales records, assignment, session ownership, abuse limits and atomic operation receipts. Sales list/detail identifies **Website chatbot**, question/callback/topic, language and venture/plot; opening FAQs or forms creates nothing. The existing visit modal handles both site visits and pickup, with pickup preselected only for the pickup action. Location sharing is still explicit and optional.

An immutable original payload and operation ID survive pending/uncertain outcomes. Fields/context stay locked until recovery or a definitive rejection. Closing does not cancel a write; exact retry returns one durable reference. A definitive validation rejection permits a corrected new attempt. A genuinely new enquiry gets a new ID after the prior outcome is resolved. Successful sends clear contact drafts. Account changes invalidate old UI responses; no contact text, transcript or coordinates are stored in localStorage/analytics. Drafts remain visibly bound to their original venture/plot unless the visitor explicitly changes that context. Public answer requests use separate sequence/context guards.

No database schema migration, new CRM, external AI, notification provider, dependency or deployment was added. English is complete; available Telugu/Hindi/Odia labels/questions use the existing locale with readable English fallback for remaining copy. Full translations remain I2-07. Existing data, account credentials, brand assets and **Developed by INOFICIA TECH PVT LTD** are retained.

Use the existing local configuration and running services. If stopped, from `D:\Radiant Terra\radiant-terra-demo`, start PostgreSQL with `npm.cmd run db:start`, then run these in separate terminals:

```powershell
npm.cmd run server:start
npm.cmd run dev -- --host 127.0.0.1 --port 5183
```

[Open the local website](http://127.0.0.1:5183/) and select the bottom-right chat bubble. Do not provision/reset existing accounts to start it. Run `npm.cmd run check` and `npm.cmd run test:access` for verification. Result: **709 application tests, 133 PostgreSQL tests, lint, TypeScript and build passed**. The existing large shared demo-bundle warning remains. See the [acceptance report and screenshots](verification/i2-06/REPORT.md) and [exact working-tree checkpoint](verification/i2-06/checkpoint.json). This increment stops at I2-06; it does not claim production readiness or authorise deployment.

## I2-05 — Matching customer requests and pickup (11 December 2026)

The public **Book a Site Visit** and **Send an Enquiry** now share `CustomerRequestDialog`, the existing native `Modal`, privacy notice, authenticated customer context and PostgreSQL Sales service. The warm ivory/green/gold design uses the existing venture photograph, exact venture/plot IDs, a compact mobile summary and a shorter enquiry form. Anonymous submissions remain supported. The explicitly labelled local simulation workspace remains separate; public entry points use the database.

Site visits default to **I'll come to the site**. **Request pickup** accepts an address/landmark, a validated HTTPS Google Maps link, or explicitly shared coordinates; every supplied method is checked. Address format requires at least ten characters and a number or three words, and rejects known country/Indian-state-only values. This is not address verification: Sales must confirm the actual meeting point. Switching back to self-arrival clears/omits all pickup fields. Changing the venture clears incompatible context.

Location is requested only on **Share current location**, once, with fresh-position and ten-second timeout settings plus an independent ten-second UI deadline. Manual entry remains usable; cancel, remove, mode/venture changes, submit and unmount invalidate older callbacks. Coordinates, accuracy and timestamp stay in the active form until submission. No IP inference, reverse geocoding, SDK/key, route parameters, analytics or shared browser-storage location cache was added.

Optional date and daypart remain independent IST preferences. A time without a date does not imply today or an appointment. Contact fields are editable but never establish identity or overwrite the customer profile. The existing locale preference is retained; new field/action labels are provided for English, Telugu, Hindi and Odia. Complete supporting-copy, option and validation-message translation remains I2-07.

`src/services/customerRequests.ts` calls the existing `/api/site-visits` or `/api/enquiries` endpoint. `server/site-visits.ts` writes one canonical enquiry in `rt_demo_journey.state.sales.enquiries` and its terminal reference in the existing `rt_site_visit_requests` / `rt_public_enquiry_requests` transaction. The shared advisory lock serializes this with other Sales writers. **No additional table or SQL migration is needed:** version-2 structured request metadata extends the existing JSON record. Legacy records remain readable without invented travel choices or historical timestamps.

Metadata records language/calling code, exact source and campaign, IST preferences, self/pickup mode and supplied pickup details. Existing Sales users open it under **Sales enquiries → saved enquiry → Overview → Site-visit request**. Address, supplied link and explicitly shared pin are separately labelled. Old records show Travel not recorded. Private pickup details are excluded from public responses, customer account projections and Management reporting.

One form attempt keeps one operation ID and original payload. Double-clicks are blocked and independently deduplicated by the service. An uncertain response retains the form and offers **Recover the same request**; exact replay returns the original reference before checking today's dates/campaign availability. Changed payload with an old key conflicts. A failed database transaction produces no enquiry/reference or success message. Recovery is transient to the open form: do not begin another request after closing an uncertain attempt without checking its outcome with Sales. No request-notification integration is configured, so no email/SMS or delivery claim is made. Saving creates no plot hold, appointment, transport guarantee or offer entitlement.

[I2-05 acceptance report, walkthrough and screenshots](verification/i2-05/REPORT.md) · [Exact checkpoint](verification/i2-05/checkpoint.json). Final validation: lint, **699 application tests**, TypeScript/build and **125 PostgreSQL tests** passed. All **22 existing local business-table fingerprints** matched; the isolated browser walkthrough created three requests and preserved all other business state/scenarios. Existing older review port 5184 still has its prior source-validation failure; use working local 5183 or the isolated 5195 walkthrough. No deployment or later increment is included.

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
# Separate terminals, only when the corresponding service is stopped:
npm.cmd run server:start
npm.cmd run dev -- --host 127.0.0.1 --port 5183
# Verification (the existing test configuration uses isolated databases):
npm.cmd run check
npm.cmd run test:access
```

[Local website](http://127.0.0.1:5183/) · [Employee sign-in](http://127.0.0.1:5183/portal?entry=employee). Existing `.env.server`, PostgreSQL configuration, package/lockfile and branding/developer attribution are retained.

## I2-04 — Marketing venture photographs (11 December 2026)

Marketing → **Venture photographs** now shows the assigned venture, canonical count, Add Photos and individual Remove actions. Select multiple files, review/remove pending previews, then use **one Upload** action. Each file is committed separately using the existing service; a partial failure retains the successful drafts and remaining selections. An uncertain response exposes **Recover previous save** and reuses the original operation before accepting another change. Success is shown only after the durable mutation and canonical gallery read. The selected venture is remembered per staff ID as an optional session-storage navigation preference; media and authority are never stored there.

The established **Draft → Published** workflow remains. New uploads use “Untitled photograph”, not a public filename; edit the title, caption, alternative text, category and visibility to publish. Existing category, order, cover, hero and replacement controls remain under **Edit details**. Drafts and published associations both count toward the **10-photo limit**. At capacity Add Photos is disabled; removal stays available. The service serializes all association creation against the venture row, checks the current revision and counts again inside the same PostgreSQL transaction. Two requests competing for a ninth gallery's final slot cannot create an eleventh photo. Normal API/seed writers use this same check; the database owner can still create exceptional legacy fixtures, which public reads safely cap.

The current session must be active with the existing Marketing/Admin role, `campaigns:view` or `campaigns:change` capability as appropriate, and an exact `rt_gallery_assignments` entry for the requested venture. Display names such as MarketingLP convey no authority. Existing CSRF/origin checks, current access revisions and terminal-operation identity are reused. Public readers return an explicit published image/display projection; private state, positions, uploader, provenance and internal revisions are omitted. Public association responses remain `no-store`.

Originals, 480px WebP thumbnails and up-to-1600px WebP display images remain in PostgreSQL `rt_gallery_media` bytea columns. UUIDs are storage identities; filenames are metadata. Central limits in `src/domain/gallery.ts` retain the existing **JPEG/PNG/WebP, 8 MiB and 20 million pixels, single-frame** policy. Sharp validates actual bytes, rejects undecodable/active formats, applies orientation and generates variants. The gallery grid loads thumbnails lazily with reserved 4:3 dimensions; the lightbox loads the display variant. Existing versioned URLs and `no-store` prevent replacement staleness. See [MDN image attributes](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/img) and [OWASP upload validation](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

Migration **8**, `server/gallery-capacity.sql`, adds only `gallery_removed_at` and its managed-collection index. **Remove detaches the association, not its file**: caption/category/order/publication evidence and bytes remain stored; published image URLs continue to work for existing references. Removed drafts remain private. There is no new physical deletion or restore subsystem. The legacy Archive endpoint retains its prior semantics, but the new UI uses Remove. Cover/hero selection moves to the remaining published collection. No campaign asset references are rewritten.

Legacy managed collections above ten remain intact and fully visible to assigned staff, with an explanatory actual count. Additions stay blocked until fewer than ten remain. Public SQL returns the first ten published, nonremoved associations by existing `position,id`; category filters use that same ten. No migration truncates rows, resets metadata or alters publication flags. The existing local dataset had ten published River Oaks photos and no over-capacity gallery; all **22 checked table fingerprints** matched before/after migration. The port-5184 review dataset intentionally has zero photos and was not silently seeded.

Public rendering: `src/components/VentureGallery.tsx`, `src/venture-gallery.css`; mutations/source: `server/gallery.ts`; staff UI: `src/portal/GalleryManager.tsx`; scoped revision notifications: `src/services/galleryUpdates.ts`. The same persisted source supplies both views. A successful mutation broadcasts only venture/revision to same-origin tabs; public views refetch with request ordering/revision guards, plus existing focus/visibility/30-second refresh. A read failure shows Retry, distinct from a genuine empty gallery. Five columns at 1366–1440px form two rows for ten photos; narrower screens use fewer columns. Locale preference remains unchanged; full gallery translation is still I2-07.

**Verification:** baseline and final lint, TypeScript/build and **691 application tests pass**. The full isolated server suite passes **119/119**, including **10 new gallery tests** for permissions, exact replay, concurrent capacity, retained legacy records, real rollback and publication. Browser checks include multi-file previews, capacity feedback, partial-batch failure/retry without duplicates, removal, Draft/Published separation, cross-tab publication refresh, reload persistence, categories and keyboard/lightbox focus. Actual screenshots and the complete [12-check report](verification/i2-04/REPORT.md) are retained with the [source checkpoint](verification/i2-04/checkpoint.json). Existing Portal bundle-size advice remains. Gallery verification does not certify deployment, provider setup or overall platform launch readiness.

Use the existing local configuration; do not reset or provision accounts again:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:migrate
npm.cmd run check
# In separate terminals only if these services are not already running:
npm.cmd run server:start
npm.cmd run dev -- --host 127.0.0.1 --port 5183
```

The existing [local public gallery](http://127.0.0.1:5183/#projects/river-oaks-phase-ii?section=gallery) and [employee entry](http://127.0.0.1:5183/portal?entry=employee#gallery) are running. The separate [isolated gallery walkthrough](http://127.0.0.1:5193/#projects/river-oaks-phase-ii?section=gallery) uses approved photos uploaded/published through normal services into a named disposable database; no original gallery was removed for verification. Its initial Marketing credentials are test-only in `verification/i2-04-review.ts`, never production credentials. To resume that retained fixture with the existing `.env.access-tests`, run `node --env-file=.env.access-tests verification/i2-04-serve.ts` only when port 5193 is free. Nothing was deployed and no later increment was started.

## I2-03 — Phase-II facts and geographic map support (11 December 2026)

River Oaks Phase-II now displays **Ragolu, Srikakulam, Andhra Pradesh** and **AP RERA P01190103045**, with the registered project/legal promoter, copy action and official register link in Documents. The corporate Visakhapatnam header stays unchanged. Public locations share `src/config/venturePublicFacts.ts`, keyed by existing venture `grove` and phase `river-oaks-phase-2`; `server/public-plots.ts` adds its public projection without rewriting inventory or historical evidence. Explicit publication state separates established facts from withheld optional data. The [source review](reference/i2-03-evidence.md) records source limitations and missing evidence.

**12 December 2026 map update:** The supplied River Oaks Layout place pin, full place URL, directions URL and share iframe now live in `src/config/ventureMapLocations.ts`, published through the existing venture facts. `VentureLocationMap` is reused in Location and the explicitly location-only Satellite fallback; the share embed needs no JavaScript API key. Plan/List and selected-plot context remain intact. No geographically aligned parcels are claimed. See [current map verification and setup](verification/river-oaks-maps/REPORT.md). The dated I2-03 baseline below predates publication of this supplied place location.

**The aligned satellite overlay is not validated or enabled for the real site.** The supplied layout is a perspective photograph with pixel-coordinate traces, not geographic parcel geometry. There is no confirmed Phase-II entrance or configured Maps key. Plan remains the initial working view; Satellite explains the limitation and offers Plan. LP No. 44/2019, the supplied map CID and nearby-place claims remain unpublished pending phase/entrance confirmation. No distances, coordinates, registration-validity claim or sample satellite overlay were invented.

The optional renderer uses supported Google Map / Polygon / OverlayView APIs with shared inventory selection/status, translucent fills, labels, selected outline, fit/zoom/pan and expanded-view viewport preservation. `ventureGeography.ts` validates owner-supplied WGS84 EPSG:4326 **[longitude, latitude]** rings, exact phase/venture, finite bounds, source/independent-review evidence and stable plot-ID joins. Missing shapes stay in Plan/List; duplicate, foreign or invalid shapes reject the overlay. A validation pass does not replace a survey/control-point accuracy review. No Drawing Library, imagery tracing, geolocation, new roles or GIS editor was added.

Maps setup checklist, **after** obtaining and reviewing the correct geometry/entrance:

1. Use an existing authorised Google Cloud project with its billing prerequisite satisfied and enable **Maps JavaScript API**. This increment creates no cloud resources or billing commitments.
2. Set `VITE_GOOGLE_MAPS_API_KEY` in the existing Vite build environment or ignored `.env.local`, then rebuild. This is a browser-delivered key, **not a secret**. Never reuse a server credential. No map ID, Places, Routes or Drawing API is required by this implementation.
3. Restrict the key to Maps JavaScript API and exact approved website/referrer origins. Local examples: `http://localhost:5183/*`, `http://127.0.0.1:5183/*`, `http://127.0.0.1:5184/*`. Add only actual authorised HTTPS UAT/production hosts; use separate environment keys where appropriate. Do not permit all websites.
4. Add reviewed geometry/destination to the existing venture configuration with its evidence reference and explicit publication state. Do not use the photographed plan's rectangle as geographic bounds. Review independent survey controls and stable parcel mapping before publication.
5. Check [Google's CSP guidance](https://developers.google.com/maps/documentation/javascript/content-security-policy) against the configured build. The server uses explicit Maps host allowlists, retains frame/form protections and does not add script `unsafe-inline` or `unsafe-eval`. Actual Google provider/CSP compatibility, attribution, tile/network failure handling and alignment remain unrun until a key/data are supplied; do not claim readiness from loader-unit tests alone.
6. Retain visible Google attribution and applicable terms/privacy disclosures, and check key restrictions on each intended origin. The loader makes no Maps request until the relevant eligible view is opened, deduplicates requests, times out after 20 seconds and supports explicit retry for network errors. Authentication/configuration rejection requires correcting configuration and reloading; it is never treated as map success.

Actual verification: **691 application tests**, lint, TypeScript and production build pass; **16 focused checks** pass. Browser checks at 1366, 390 and 320 pixels verify facts, copy action, no page overflow, original plan/expanded view, satellite fallback, selected restricted plot/List synchronization and locale preference. Eight geography/loader tests use clearly fictional isolated data. The inherited Portal bundle advisory and existing review Sales-data error (site-visit options cannot load) remain. No customer request was submitted, no database reset/migration was performed, and nothing was deployed.

Local preview: [River Oaks Phase-II](http://127.0.0.1:5184/#projects/river-oaks-phase-ii). With the existing PostgreSQL instance and ignored `.env.access-review`:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run build
npm.cmd run access:review
```

Reuse the running port-5184 review process; do not start a duplicate or provision/reset existing accounts. See the [13-check acceptance report](verification/i2-03/REPORT.md), screenshots and [exact working-tree checkpoint](verification/i2-03/checkpoint.json). I2-04 and later increments were not started.

## I2-01 — Compact public header (11 December 2026)

The shared public header now uses one compact row (about 93 CSS pixels, previously 193) with the original Land Power logo, current location, navigation, language selection, actual session actions and the existing site-visit flow. Below 1350 pixels it becomes a 73-pixel top row with a scrollable inline menu. The homepage, company/service/development pages and River Oaks venture page share the same component. Department and account pages keep their established shell.

English, Telugu, Hindi and Odia immediately translate the **public header/menu only**, including accessible control names and customer/staff account actions. The preference uses the dedicated `land-power.header-locale` key, falls back to English for invalid values and stays usable in memory if storage is blocked. Proper names, routes, plot/campaign context and authentication are preserved. The translated header has its own `lang`; the English document remains English. Page copy, forms, validation and chatbot translation remain for I2-07. No translation package or new media was added.

Public spacing and action styles are scoped in `src/public-shell.css`. Decorative trailing CTA arrows were removed from campaign, site-visit, enquiry, continuation and workspace-launch actions. Functional chevrons, back controls, map zoom, previous/next controls and new-window indicators remain.

**Actual checks:** baseline 670 tests passed; updated lint, TypeScript/build and **675 application tests** passed. Browser checks cover all four languages at desktop/mobile widths, 320-pixel menu overflow, navigation/anchors, customer and staff sessions, campaign-to-venture context and isolated site-visit form validation. The saved local review dataset has an existing Sales validation error that prevents its site-visit options from loading; it was preserved, and the same form passed in the existing isolated fixture. The large Portal chunk advisory remains. No deployment or overall launch-readiness claim is made.

Local preview: [Land Power](http://127.0.0.1:5184/). Use the existing PostgreSQL setup and ignored `.env.access-review`:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run build
npm.cmd run access:review
```

Reuse the running review process if port 5184 is already occupied. See the [12-point acceptance report and walkthrough](verification/i2-01/REPORT.md), [browser measurements](verification/i2-01/browser-metrics.json), and [source checkpoint](verification/i2-01/checkpoint.json). No database reset, migration, credential or role change was performed for this increment.

## Land Power Enhancement 05C — Shared workspaces and Management charts (10 December 2026)

**Review locally: [Employee entry](http://127.0.0.1:5184/portal?entry=employee).** This increment applies the approved ivory/gold/dark-green design to customer account flows and all eight departments, preserving the 05A authenticated navigation and 05B user-management rules. Shared headers, summary cards, pagination, forms, tables and focus-contained dialogs replace inconsistent operational styling. Public copy, the original logo, real plot geometry/measurements and current developer credit are preserved.

Management now includes recorded plot-status bars, collected/outstanding comparisons over the **same complete-financial cohort**, separate enquiry/appointment/purchase counts, and original-booking/payment activity trends. Charts use the accepted authorized snapshot and provide exact-value tables and scoped read-only report links. Current position remains distinct from IST period activity. Accepted value, dues and financial coverage remain separate; partial/unknown values are not displayed as verified zeros. Refresh failure retains the old capture; CSV exports all matching permitted rows from that same snapshot. No historical balance, unsupported conversion funnel or synthetic trend was introduced.

Sales has actual KPI/queue shortcuts, stable sorting and ten-row pagination; Inventory has stable sorting and twenty-row pagination. A safe captured appointment projection was added to Management without a schema migration or new business records. **Recharts 3.11.3** provides lazy-loaded native SVG charts; the existing services remain authoritative.

Existing local setup:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run build
npm.cmd run access:review
```

Reuse the already-running port-5184 review process instead of starting a duplicate. PostgreSQL and the existing ignored `.env.access-review` are required; do not provision/reset accounts just to start. This verification used the isolated review database, did not deploy UAT, and changed no credentials. Fresh installation uses `npm.cmd ci --include=dev` after stopping this project's processes holding native dependency files.

**Verified:** lint, TypeScript/build, **670 application tests** (including **11 focused 05C tests**) and **109 PostgreSQL/API tests** passed. Browser evidence covers all eight departments, representative forms/details, customer flows, mobile/tablet layouts, actual CSV download and failed-refresh recovery. Read-only before/after hashes confirm preservation after reporting operations. Email/SMS providers remain unconfigured; actual delivery is unavailable. The pre-existing large Portal bundle warning and one low transitive dependency advisory remain documented.

See [implementation, definitions and walkthrough](verification/workspaces/REPORT.md), [complete route/state coverage and screenshots](verification/workspaces/COVERAGE.md), and [precise source/evidence checkpoint](verification/workspaces/checkpoint.json). Older sections below are retained as delivery history; the current 05A/05B server authorization model remains in force.

## Land Power Enhancement 05B — Administration and user management (9 December 2026)

**Local review: [Employee entry](http://127.0.0.1:5184/portal?entry=employee#administration).** This increment uses the existing, isolated 05A PostgreSQL review database. It has not been deployed to shared UAT. The original Land Power logo, package `radiant-terra-demo`, internal project `M_Inoficia_RL`, and current developer credit are preserved. See [the 05B verification and walkthrough report](verification/admin-access/REPORT.md) and [the exact source checkpoint](verification/admin-access/checkpoint.json). The older delivery-stage sections below remain historical documentation; this section supersedes their local-profile Administration editor and fixed-only permission descriptions.

Admin's **Demo Controls** now groups the twelve existing routes into eight department cards, with a separate Manage Users action. Opening a workspace keeps the same authenticated Admin identity. The modal has four/two/one columns, keyboard focus containment, Escape, and focus return. Management and ordinary employees cannot open this launcher or Administration by guessing routes or API URLs.

**Team Access** is the canonical server account editor. Staff and Customers are separate views, with distinct-account counts, name/username/contact search, module/role/status filters, and ten-row pagination. Last sign-in is an actual successful server sign-in time; older missing evidence says Not recorded. Staff creation/editing supports name, unique username, role, explicit permission exceptions and Active/Inactive. Customer edits permit status only; ownership, customer role, verification and identity documents are not edited here. Shared Settings and Administration History remain adjacent sections. The history combines new SQL audit events with preserved earlier D13 events and supports actor, target, action and inclusive IST-date filters.

### Canonical access, credentials and persistence

- `rt_accounts` remains the identity source; its stable UUID and `source_profile_id` survive edits. `record_revision` protects concurrent editors. `access_revision` advances for username, role, status, permission or password changes and invalidates older sessions, even after A → B → A. A name-only edit advances only the record revision. Current permissions are checked by the server for every protected operation, terminal recovery and export; source-module relationship rules still apply.
- `src/domain/accountAccess.ts` retains the role baselines: Inventory → Inventory; Marketing → Campaigns/Website Content; Sales → Sales/limited Bank & Loans; Finance → Plans/Collections/Bank & Loans; Documentation → Documents/Registration; Customer Support → Support; Management → Reports; Admin → all existing modules. Customers retain only their own customer journeys. Gallery assignment and loan/document/transaction rules are not bypassed by a module grant.
- `src/domain/accountPermissions.ts` is the shared server/UI evaluator. For supported actions, an explicit Allow/Deny replaces the role baseline; missing entries inherit. Denying View also denies that module's changes/export. Collections is read-only and Management exposes View/Export. “Make changes” groups each module's existing mutation service; it is not a new approval or payment capability. Administration cannot be granted as an individual exception and requires the Admin role. Admin has all supported actions and does not accept overrides. Changing role visibly clears previous exceptions; new exceptions are explicit replacements.
- Usernames are canonical lowercase, 3–254 permitted characters, with database uniqueness. Renaming disables the former primary login and reserves it to the same identity; it never transfers another user's alias. No existing password was reset or reprovisioned for 05B. New staff need an Admin-entered **15–128-character initial password**, hashed by the existing salted scrypt service. The initial ten-account demo exception does not apply to new staff. Credentials are input-only, kept out of audit/outcome payloads and persistent browser state. There is no new staff invitation/password-reset delivery flow; the administrator must use a secure manual handoff. Email/SMS providers remain unconfigured, and this form never claims delivery. Existing customer signup/activation is unchanged.
- A removal confirmation names the account and explains the impact. Last-Admin protection counts only active accounts with a usable password verifier. All roster changes share the existing PostgreSQL advisory transaction lock and validate the latest roster before commit. A second usable Admin permits confirmed self-demotion/deactivation; the affected session ends. Pending/inactive accounts do not count. Reactivation requires normal authentication and never revives old tokens.
- Additive **migration 7**, `server/admin-users.sql`, adds record revisions, permission exceptions, actual last-sign-in evidence, audit change payloads and alias enablement. Earlier migration files/checksums remain intact. It creates no users, credentials, business events or public content. Repeated migration and once-only provisioning preserve edited names/roles/statuses/passwords. The retired remote D13 staff mutation returns a direction to use User Management, preventing competing editors. Browser-local historical simulation data is not imported or reset.
- Staff values, audit evidence and terminal outcome commit in one SQL transaction. Audit captures the actual actor's pre-change name/role, including self-renames. Conflicts and no-ops create no successful event; no-ops consume no scenario. The independent existing **Next administration action** Failure persists only a technical outcome and resets that control. Genuine persistence failure rolls back the complete change. Exact replay returns the original outcome without reapplying its values, followed by a fresh canonical read. An uncertain response exposes Recover original save; that request remains in the authorized editor's memory only.
- Shared Settings reuses the existing domain service but commits only its Administration/contact fields and owning revision. It does not save temporary customer/staff execution projections or unrelated source records. No-op settings saves do not update the source dataset; no-op/failed settings saves add no successful audit event.
- Same-origin tabs receive affected-account invalidation after durable success. Protected responses recheck current authorization; focus/visibility also refresh the session. Separate devices are denied on their next protected request, not by a new push/polling service. A name edit does not revoke other workflows. Private directory/history/preview state is cleared when authentication is lost. Dirty editors warn on normal closure/navigation.

Administration owns accounts and the three public contact-display fields only. Inventory owns venture/plot facts; Marketing owns campaigns and website copy; Sales owns enquiry/visit/quotation work; Finance owns plans and authorized loan work; Documentation owns reviews and registration/handover; Support owns conversations and updates; Management owns read-only reports. Development/IT owns code, fixed capability definitions, schemas, templates and integrations. Admin's all-module access still uses these existing department services and their business validation.

### Local startup and checks

The existing ignored `.env.access-review` and `.env.access-tests` files contain local-only connection configuration. Do not replace them with shared UAT values. The prepared review database is already migrated; do not rerun account provisioning or reset it just to start the server.

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run build
npm.cmd run access:review
```

Open [the local review](http://127.0.0.1:5184/portal?entry=employee). If it is already running, use the existing process instead of starting another on port 5184. Existing staff credentials remain unchanged.

```powershell
npm.cmd run check
npm.cmd run test:access
node --env-file=.env.access-tests --test server/tests/admin-users.test.ts
```

The database suite creates disposable guarded local test databases. `npm run check` passed lint, 659 application tests and TypeScript/Vite build; the full server suite passed 109 tests, including 20 focused Administration cases. Vite still reports the large Portal chunk warning. Migration was applied twice with identical account/customer/source hashes. Tests preserve a genuine test booking and enquiry through account edits. Browser evidence covers desktop/tablet/mobile, launcher focus/Escape, search, rename/restore, settings and history. New-staff credential submission, access-change races and injected failures were exercised through integration tests, not against shared UAT or real recipients. Broader department styling, analytics/charts and Prompt 5C are not implemented in this increment.

## Land Power Enhancement 05A — authenticated accounts and customer journeys (9 December 2026)

**Current review: [http://127.0.0.1:5184/](http://127.0.0.1:5184/)**, using a separate local PostgreSQL review database. Shared UAT and the ordinary 5183/5283 database were not migrated or provisioned for this increment. Older sections below describe their delivery stages; this section supersedes their prepared-persona access and department-access descriptions. Internal project: `M_Inoficia_RL`; package, original Land Power logo and current developer credit remain unchanged.

Customer and employee sign-in now use the same authoritative server session. Customers land on Explore Plots and can open only their own My Account. Employees land in their assigned department. Admin retains Admin identity while opening all twelve existing modules and the existing Demo Controls launcher. Public logo/home navigation, reload and back/forward preserve the session. Sign Out invalidates it and clears private client state. Prepared-profile dropdowns and `mode=local` URLs no longer grant access through the website; old browser-local records are preserved without being imported into SQL.

| Stable prepared source | Username | Current server capabilities |
| --- | --- | --- |
| `aarav` / Aarav Demo | AaravLP | Customer; own records and bookings |
| `meera` / Meera Demo | MeeraLP | Customer; own records and bookings |
| `administration-team` | AdminLP | All existing modules and Demo Controls |
| `inventory-team` | InventoryLP | Inventory |
| `marketing-team` | MarketingLP | Campaigns, Website Content, assigned gallery |
| `sales-team` | SalesLP | Sales, limited Bank & Loans, existing customers/reservations |
| `finance-team` | FinanceLP | Plans, read-only Collections, Bank & Loans |
| `documentation-team` | DocsLP | Documents, Registration & Handover |
| `support-team` | SupportLP | Support and purchase-gated updates |
| `management-team` | ManagementLP | Reporting/export only |

All ten requested initial logins were verified locally. Employee initial labels use the usernames; customer display names remain Aarav Demo and Meera Demo. `src/domain/accountAccess.ts` is the fixed capability map, enforced in the API as well as navigation. Roles, IDs and display labels remain separate. SQL accounts are checked for Active status and current access revision on every protected operation/recovery/export. Role A→B→A and deactivate/reactivate invalidate old sessions. Name-only changes do not. Module projections, request-linked Support summaries, Bank RPCs and Management snapshots avoid returning unrelated department datasets.

Additive migration **6** is `server/account-access.sql`. It adds explicit source-profile links, case-normalized unique login aliases, access-revision enforcement, one-time provisioning evidence, general-enquiry request identity and actual authenticated actor evidence for new SQL audit events. Old history is not relabelled. `server/migrate.ts` now grants connection access to its actual target database rather than a hardcoded database name.

Provisioning is explicit and transactional, in `server/demo-accounts.ts`. It accepts only a guarded local `radiant_access_test_*` / `radiant_access_review_*` database. Stable profile mappings preserve existing UUIDs and ownership; ambiguous contacts or unrelated username collisions abort. The completion record prevents subsequent runs from resetting passwords, restoring roles, reactivating or recreating deleted identities. The requested initial credential is supplied only via ignored server configuration. Its **12-character** exception applies only to these ten accounts; normal signup/activation/password creation stays **15–128 characters**. Sign-in checks the stored salted scrypt verifier without a creation-length check and never trims passwords. No provisioned contact is falsely marked verified, and no password is in a client bundle, UI hint or report.

### Run this isolated review

The current machine's `.env.access-tests` and `.env.access-review` are already configured and ignored by Git. For a fresh checkout, use `server/access-review.example.env` to configure the existing local owner/runtime connections privately. The migration control URL must end in `/postgres`; setup/tests generate and guard their own database names. Supply `DEMO_INITIAL_PASSWORD` through that server-only file. Do not run ordinary setup/reset over an existing application database.

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
# If the local database service is stopped:
npm.cmd run db:start
# Explicit isolated setup/provisioning; repeat runs preserve saved access:
npm.cmd run access:setup
npm.cmd run build
npm.cmd run access:review
```

Use one server process on 5184; reuse it if it is already running. `npm.cmd run demo:provision` explicitly reruns the tracked operation against `.env.access-review`. It is never part of startup. `npm.cmd run check` and `npm.cmd run test:access` run verification; the latter creates/drops isolated fixture databases, using the configured PostgreSQL service. Dependencies and lockfile were reused.

Book Plot directs guests to Customer Login with validated `book`, `venture` and an allowlisted `returnTo` hash. View/filter/campaign context survives, but no URL supplies an accepted price or permission. The server rechecks current availability/quote before explicit booking. Login creates no booking, payment or hold. An employee retains employee identity and receives an explicit customer-login transition; the existing staff-assisted reservation flow remains separate. River Oaks uses its established simulated booking; fictional Meadows has no server booking process and is not given a fabricated one.

Send an Enquiry now accepts guests or the authenticated customer. Name and international mobile are required for guests; email and remarks are optional. A customer's available contacts come from the session-owned server profile. `POST /api/enquiries` appends to the same canonical Sales queue as site visits, with a separate `Website enquiry` source, `New` status and real reference. Atomic request deduplication and receipt recovery prevent accidental duplicates. Expired sessions do not silently submit as guests; account changes clear form buffers. No account, visit, booking or campaign attribution is invented from contact matches or ordinary browsing.

Sessions retain HttpOnly, SameSite=Strict, configured-origin/CSRF checks, eight-hour expiry and Secure cookies under HTTPS. Private responses are scoped to account/access context; Management export and protected print preparations recheck access. Logout/account changes clear state across tabs; focus/resume/request checks catch external revocation. There is no push-revocation or polling service. One browser cookie represents one identity at a time.

Final evidence: **657 application tests and 89 database/API tests passed**, with lint, TypeScript and production build. See the [05A implementation report](verification/access/REPORT.md), [test log](verification/access-server.txt), [local account mapping](verification/access/provisioning.json), and [precise checkpoint](verification/access/checkpoint.json). Desktop/mobile browser captures and a short walkthrough are included. A pre-existing large Portal bundle warning remains. Real OTP delivery remains unavailable until providers are configured; isolated provider tests pass. No real money or external messages were sent.

**5B** user-management/Demo Controls redesign, **5C** departmental/dashboard design, and shared-UAT deployment/provisioning remain separate follow-on work. The current reviewed changes are local; they are not a production-readiness declaration.

## Land Power Enhancement 04 — simplified registration (9 December 2026)

The current customer entry is `/portal?entry=customer`: **Sign in** or **Create account**, with **Have an activation code?** as a secondary flow. Self-registration now has three steps: **Your details → Verify contact → Set password**. Full name, email and international mobile are required; the country code is editable. Optional city entry reuses the existing autocomplete/current-location component. **Aadhaar and PAN are not signup inputs or API requirements.** Original logo, Land Power gold/ivory styling, developer credit, guest browsing and enquiry entry points remain.

Choose Mobile or Email. Only that chosen, verified contact becomes the new account's login. The secondary contact stays unverified and cannot reserve a login, claim an existing profile or recover another account. Signup does not merge customers by contact. Staff-prepared profiles and legacy logins retain their existing identity and activation rules. The older 4 December signup description below is historical and superseded by this section; its staff directory and location facilities remain.

**Real code delivery is blocked by missing provider configuration.** The working local app truthfully displays that dependency. No real email/SMS was sent and no shared UAT was changed. The completed flow was tested with an explicitly isolated adapter, never a runtime OTP bypass.

### Local commands and review

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run server:start
# In a second terminal in the same directory:
npm.cmd run dev
# Verification:
npm.cmd run check
npm.cmd run test:server
```

Open [Customer sign-in](http://127.0.0.1:5183/portal?entry=customer). The existing `Start-Radiant-Terra.cmd` remains the usual launcher; do not start duplicate processes on occupied ports. The local v5 migration has already been applied and the local API restarted. After future server-code/provider changes, restart this project's API; the launcher deliberately reuses a healthy existing process. Dependencies/lockfile are unchanged.

Final verification: **655 application tests, 73 server tests, lint, TypeScript and build passed**. The pre-existing large shared demo-bundle advisory remains. See [implementation, acceptance evidence and limitations](verification/signup/REPORT.md), [local preservation evidence](verification/signup/migration.json) and [checkpoint](verification/signup/checkpoint.json). The test databases were removed after evidence capture. Enhancements 05/06 and deployment were not started.

### Account, challenge and migration contract

`server/signup.ts` owns pending attempts/deliveries, exposed through `/api/signup`, `/api/signup/status`, `/api/signup/verify`, `/api/signup/complete`. `server/simplified-signup.sql` is additive migration **5**. Existing Aadhaar columns are retained with all-or-none nullable evidence; no dummy identifiers are inserted. Existing rows receive only `signup_origin=legacy`. New self profiles receive `self`; the authoritative unique trusted credential remains `rt_accounts.login`. Legacy directory email uniqueness is preserved by a partial index; an unverified self-signup email no longer globally reserves an address. Passwords, IDs, ownership, old verification flags, bookings and source evidence are unchanged by migration.

No active customer/account/session exists for a new self-signup until completion commits. The transaction locks the pending attempt, checks its current proof/revision/expiry, creates the customer and server-assigned customer account, consumes the grant, and saves session plus completion evidence together. Unique login enforcement rolls the entire new profile back on collisions. Concurrent identical completion/recovery returns the original authorised session; changed material cannot overwrite a password or create another account. Unknown responses retain the original in-memory request; reload recovers via the tab's opaque attempt handle. Passwords and codes are never stored in browser storage. Once an account is confirmed complete, use ordinary sign-in if its original session has expired or been signed out.

Default policies: provider code **10 minutes**; pending attempt **30 minutes**; verified grant **15 minutes**, also bounded by attempt expiry; **60-second** resend cooldown; **3 sends / 15 minutes** per destination/attempt; **5 checks / 15 minutes** per attempt and destination, with separate IP limits. Known prior challenge SIDs are cancelled before replacement, including known activation-purpose challenges when sharing a Verify service. If a send outcome is uncertain and its SID is unknown, a **10-minute** wait prevents reuse of an unexpired unknown provider challenge. Resends never reset guessing limits. The UI uses server timestamps/policies for its countdown; it never treats its own step or timer as proof. Configure Verify for the documented ten-minute validity, not a longer custom validity.

Passwords remain **15–128 characters**, untrimmed, with salted Node scrypt (`N=32768`, `r=8`, `p=3`). Existing HttpOnly/SameSite=Strict, secure production cookies, eight-hour sessions, same-origin JSON/CSRF controls, access-revision revocation and sign-in throttling remain. There is no existing Forgot password implementation; no fake recovery link or unverified-contact reset was added. Existing activation still verifies the intended legacy customer's email and phone, then chooses/uses its password; its UI now reads the 10-minute code/30-minute activation-session policy from the server. The older raw manual-token route remains disabled as it was before this enhancement.

Signup KYC removal does **not** waive the earlier booking identity requirement. A new customer can sign in, browse and enquire, but reservation/booking services reject absent identity evidence. The earlier application has no secure KYC-update screen for an already-created customer; that separate later flow remains necessary before such an account can book. This task does not invent identity evidence or merge it with a staff-created profile.

### Delivery configuration

Set secrets only in the existing private server environment. These placeholders are also documented in `server/signup-provider.example.env`:

```dotenv
VERIFICATION_PROVIDER=twilio
TWILIO_VERIFY_SERVICE_SID=VA_REPLACE_WITH_VERIFY_SERVICE_SID
TWILIO_API_KEY=SK_REPLACE_WITH_SERVER_API_KEY
TWILIO_API_SECRET=REPLACE_WITH_SERVER_SECRET
TWILIO_VERIFY_CHANNELS=email,sms
# Optional city lookup, independent of OTP:
GEOAPIFY_API_KEY=REPLACE_WITH_SERVER_KEY
```

Use `TWILIO_VERIFY_CHANNELS=email` or `sms` for just the available channel. Email needs the Verify/SendGrid integration, verified sender/domain and template; SMS needs the service's channel, country and sender permissions. Acceptance by the provider is not a guarantee of receipt. Passwords are never delivered by either channel. Templates should describe customer contact verification; existing staff-prepared accounts use the secondary activation entry. Runtime configuration rejects a test/fixture provider. Test injection is restricted to loopback and `radiant_signup_test_*` / `radiant_signup_review_*` databases, with a visible simulation label and no debug-code API.

Production delivery, real-device autofill, inbox/SMS arrival, accessibility screen-reader testing and operational retention of expired pending registration data remain unverified/outside this local implementation. This increment is not a production-readiness or KYC certification. Current authentication accounts use PostgreSQL; the separate explicitly labelled simulation workspace remains a demo.

## Land Power hero and public contact enhancement — 5 December 2026

The homepage now reuses the exact villa photograph already shown beside “A real estate partner with a human soul.” The original was recovered from `https://www.landpower.in/assets/hero/hero.png` at **2752 × 1536** and encoded without resizing as `public/assets/land-power/villa-2752.webp` (708,852 bytes). Existing smaller image variants remain for responsive delivery, and the company section retains its image. The hero uses proportional `object-fit: cover`, responsive positioning and a dark gradient for the unchanged headline/buttons. Logo, navigation, typography, property search and gold/ivory theme remain intact.

`src/domain/publicMarketing.ts` is the shared public business-contact source. Mobile display is **+91 9573166341**, telephone destination is `tel:+919573166341`, and WhatsApp targets `919573166341` with the existing message text preserved. I2-09 keeps the withheld landline and two business email addresses as `null` and omits their rows. Policy contact uses the existing approved mobile. No placeholder destination or invented replacement is published. The HTML/no-JavaScript fallback is updated too. There is no CSS-only hiding or underlying old mail/call destination. Private backend recipients, credentials, customer/staff records and historical evidence were not changed.

Files changed for this request: `src/domain/publicMarketing.ts`, `src/components/PublicHomepage.tsx`, `src/components/PublicSections.tsx`, `src/components/PublicContent.tsx`, `src/components/MarketingPhoto.tsx`, `src/public-homepage.css`, `src/public-content.css`, `index.html`, `tests/public-marketing.test.ts`, the new full-resolution villa WebP, and this README. Earlier customer-verification work remains separate and preserved.

Verification: `npm.cmd run check` passed lint, all **629 tests**, TypeScript and build; a final build after the policy-text styling change also passed. The existing 794 kB demo-bundle advisory remains. Desktop 1440 × 1000, tablet 768 × 1024 and mobile 375 × 900 screenshots were inspected; an additional 320-pixel layout check found no horizontal overflow or clipped heading. Mobile menu/dialog keyboard closure, property filtering, policy pages, and both customer/employee login entry points were checked. Call and WhatsApp destinations were inspected without contacting anyone.

Evidence is under `verification/homepage-enhancement/`: `check.txt`, `build.txt`, `desktop.jpg`, `tablet.jpg`, `mobile.jpg`, the original source PNG, and `public-output-audit.json`. The repeatable read-only `audit.mjs` scanned all 32 built files, the served HTML/contact modules, four inline development source maps, and the relevant public catalogue/gallery/venture JSON. No forbidden old contact value was found; the production build emits no source maps. Run it with `node verification/homepage-enhancement/audit.mjs` while the local app is available. No database migration, enquiry submission, call/message, remote deployment or cache purge was performed. Existing third-party caches or separately deployed copies are outside this local verification. No missing asset or implementation blocker remains for this request.

## Customer verification, location and employee directory — 4 December 2026

This increment extends the current Land Power portal in the same project. It preserves the current brand, authenticated department permissions, accepted transactions and earlier demonstration evidence. It does not introduce a new numbered module or certify production readiness.

**Live activation is blocked until delivery providers are configured.** No email/SMS or location-provider credentials were present during this implementation. The runtime reports this truthfully; it has no demo OTP, console-code fallback, or automatic verified flag. Existing account sign-in remains available. City text can be entered manually without a location provider; autocomplete/current-city lookup needs its provider key.

### Customer and employee flow

1. Open `/portal?entry=customer` and select **New customer**. Supply the customer details, a city/state/country location, a mobile with its international country code, and a password. Aadhaar remains mandatory and PAN optional.
2. **Register & send email code** saves a pending registration and requests a code at the supplied email. It creates no signed-in account yet. The **Activate customer Account** screen verifies email, then sends/checks an SMS code for that exact registered phone.
3. **Activate & sign in** creates the account only after both verifications. A staff-created customer uses the same activation screen and chooses a password after verification. Employees can request the email, but cannot retrieve the code, approve a phone or activate on the customer's behalf.
4. Authorised `sales` staff land on **All customers** after login. Administrators use **Customers & reservations → All customers**. Search includes name/email/phone/location; 25-row pages allow access to the complete directory. It shows location, contact details, masked identity endings, verification status, account availability and registration time. Customers/Marketing/anonymous callers cannot access this directory. Full Aadhaar/PAN and credentials are excluded from every directory response.

Existing customers retain their records and active accounts. Migration does not invent a location or contact verification. Missing values show **Not recorded / Not verified**. Contact verification proves access to an email/phone only, not identity, Aadhaar validity, legal eligibility or phone ownership beyond that verification.

### Provider setup required

The server adapter uses [Twilio Verify for SMS and email](https://www.twilio.com/docs/verify/email). Email requires its SendGrid integration, a verified sender/domain and verification email template. Configure a Verify service for the intended destination countries, with fraud controls and a spending limit. Use the default ten-minute code validity expected by this application; confirm deliverability in India/Qatar and any other intended countries with the provider. No provider account, paid plan, sender approval or real delivery was created/tested here.

Set these values securely in the existing private server environment, not in `VITE_` variables, source control, screenshots or chat:

```text
TWILIO_VERIFY_SERVICE_SID=your Verify service SID (VA...)
TWILIO_API_KEY=your server API key SID (SK...)
TWILIO_API_SECRET=your server API secret
GEOAPIFY_API_KEY=your server Geoapify key
```

The adapter checks exact Verify service, destination and verification SID; an approval from another challenge cannot verify the current customer. [Twilio verification checks](https://www.twilio.com/docs/verify/api/verification-check) manage the actual codes; no raw OTP is stored or returned by this application. Configure the provider email template to direct customers to the site's **Activate customer Account** screen. A request accepted by the provider is not a guarantee of inbox/SMS delivery.

[Geoapify city autocomplete](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) supplies city/state/country labels. Only labels are saved. **Use my current location** is optional and appears only on the customer's own form, never on a staff form for another customer. It requests browser permission, rounds coordinates to two decimal places before sending them to reverse geocoding, and never persists coordinates. The user reviews/edits the city; current position is not claimed as verified residence. Denial, timeout and missing provider retain manual entry. Browser geolocation needs a [secure context and user permission](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition); localhost is suitable for local testing. No IP-based location inference or background location tracking was added.

Apply schema and verify from the existing directory:

```powershell
cd 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:migrate
npm.cmd run check
npm.cmd run test:server
.\Start-Radiant-Terra.cmd
```

The launcher reuses a healthy API. After changing provider environment values, restart this project's API process before launching again. Keep the existing exact `APP_ORIGIN`/HTTPS cookie protections. The implementation was verified at `http://127.0.0.1:5183/portal`; a separately hosted copy or reverse proxy must receive the same code/configuration and migration. No remote deployment or origin-security relaxation is included.

### Integrity, delivery failures and recovery

Migration 3 (`server/customer-verification.sql`) adds nullable customer location/verification timestamps and separate pending-registration, activation and delivery-intent records. Versions 1–2 remain unchanged. No seed/default verification is created. The existing PostgreSQL runtime role receives only the additional table/column privileges required. Secrets and raw identity encryption stay server-side.

Registration uses a stable request ID, a random activation secret and a keyed material fingerprint. Exact replay does not insert another customer or send another message. A send intent is committed before the external provider call. An interrupted/uncertain delivery remains **Sending** or **Unavailable**; it never becomes an approved contact and is not automatically resent. Explicit new resend attempts wait at least 60 seconds; at most three deliveries per customer/channel are requested within 15 minutes. Separate destination/IP check limits restrict guessing. A new email verification after expiration also clears the prior phone approval.

Email and phone codes expire after ten minutes; the verified activation session lasts thirty minutes. Final activation locks the exact record and atomically stores the account, verified timestamps, session, completion identity and audit event. Exact completion retry returns the original session while it remains authorised; changed content/operation identities cannot create a second account. Session recovery material is scoped to that browser tab; password/identity fields and OTPs are never copied to browser persistent storage. If a password must be re-entered after an interrupted staff-created activation, use the original password for that completion request or sign in after a confirmed result. Old manual invitation records are preserved, but the former raw-code read/activation path is disabled.

Provider transport cannot form a distributed transaction with PostgreSQL. A successful external approval followed by failed local persistence can require a fresh verification attempt; no verification is fabricated to conceal that failure. The existing network/IP rate limiter uses the direct connection address, so a production reverse-proxy deployment also needs a reviewed trusted-proxy/rate-limit strategy. Pending registration retention, account recovery, sender compliance, operational monitoring and production security review remain launch work.

### Customer visit counts — requirements, not enabled by this change

Yes, the database can track visits for a signed-in customer. A proposed definition is one new visit after thirty minutes of inactivity; refreshes/page navigation in that window remain the same visit. Keep page views as a separate metric if needed. Decide the definition before implementation.

Required pieces: a customer-authenticated server endpoint; a random visit/event ID for deduplication; server timestamps; a small visit table linked to the stable customer ID; first/last visit and count projections; a privacy notice and applicable consent choices; retention/deletion rules; and an authorised employee report. Do not use Aadhaar/PAN, GPS or browser fingerprinting as the visit identifier. Anonymous visits need a separate random identifier and cannot reliably identify a specific customer across devices, private browsing or cleared storage. Signed-in visits across devices can be linked to the same account. No analytics collection or third-party analytics script was enabled here.

### Verification and review

Baseline: lint, TypeScript, build and 624 application tests passed. Updated checks: 629 application/provider tests and 41 isolated PostgreSQL tests passed, including registration replay, partial verification, wrong/expired codes (including expiration during a provider check), one-time activation races, missing/failing delivery, pagination, inactive-account labels, permission denial and preservation. Logs: `verification/customer-enhancement-baseline.txt`, `verification/customer-verification-check.txt`, `verification/customer-verification-server-tests.txt`. The existing large-bundle advisory remains.

Migration ran twice against the local installation; existing table counts/hashes were preserved (customer columns are additive), with no customer/booking creation. Evidence: `verification/customer-verification-migration.json`. The only pre-existing accounts were retained; customer/project/reservation counts remained zero. The isolated browser fixture used only fictional customers and test-provider dependencies, with no external delivery. Browser checks covered employee sign-in, the complete customer directory, location search, city selection, the renamed activation heading, email then phone verification, and the real installation's truthful missing-provider state. Password creation/final activation was exercised through automated isolated services, not by entering a new user credential in the browser.

Review the current installation through **New customer**, **Activate account**, and an authorised employee's **All customers**. For reproducible fictional UI checks, `server/review-customers.ts` creates a separately named temporary database on port 5285; run it in an interactive terminal and enter `stop` to remove that fixture. It is never imported by the application server. This review's temporary server and database were removed after verification. Real inbox delivery, real SMS delivery, real GPS/reverse-geocoding, provider billing/approval, external HTTPS deployment, mobile hardware and production certification are **blocked/unrun** until the provider/environment setup is completed.

## Land Power public homepage — 2 December 2026

The root URL now presents the approved Land Power homepage. Current visible identity: **Land Power**, **Real Estate & Constructions**, headline **Real Estate Handled the Way It Should Be**, credit **Developed by INOFICIA TECH PVT LTD**. Client legal identity: **LAND POWER LLP**. Internal project `M_Inoficia_RL`, package `radiant-terra-demo` and storage key `radiant-terra-demo:v1` are unchanged. Historical descriptions below refer to the previous demonstration releases.

Public browsing uses reviewed development overviews and category information, not synthetic inventory. Site-visit actions open a contact dialog; no public enquiry submission API is configured. Customer and employee links use `/portal?entry=customer` and `/portal?entry=employee`, sharing the existing server authentication and role enforcement. The simulation remains at `/#explore`, with all its existing deep links.

Run `npm run dev` from this directory and open http://127.0.0.1:5183/. The existing Windows launcher additionally starts the database and API for login. No migration is needed for this homepage update. See [implementation and validation report](verification/land-power/IMPLEMENTATION.md).

**Open in VS Code:** `D:\Radiant Terra\Radiant Terra.code-workspace`, or use File → Open Folder → `D:\Radiant Terra\radiant-terra-demo`. Application source is in `src/`; the Node/PostgreSQL backend is in `server/`. This TypeScript project uses `package.json`, not a Visual Studio `.sln`. Generated `node_modules/` and `dist/` are not source code. Previous release archives/checksums have been organised into `D:\Radiant Terra\releases`; older handoff paths refer to the same unchanged filenames there. See `D:\Radiant Terra\START-HERE.md`.

**Windows startup:** this PC now starts the website automatically when Jitendra signs in to Windows, using the current-user **Land Power Local Website** Startup shortcut. The launcher starts public browsing first, starts Docker Desktop if needed, waits for the database, and starts the login API. It reuses healthy services. For a manual retry, run `Start-Radiant-Terra.cmd`. See [automatic-start verification](verification/windows-autostart.md). There is no need to reinstall each time. Before `npm ci`, stop this project's Vite/API/watch processes; a running Vite process can lock Rolldown's native `.node` file and cause `EPERM`. The 25 November reinstall repair is recorded in `verification/dependency-repair-check.txt`; the 30 November startup repair passed lint, all 617 application tests, TypeScript and build in `verification/startup-repair-check.txt`.

**D13-R02 · 25 November 2026 IST.** Administration adds existing demo staff access and three shared contact-display fields. See [handoff](HANDOFF.md), [46-check acceptance report](ACCEPTANCE-D13.md), [walkthrough](WALKTHROUGH-D13.md), [browser evidence](verification/d13-browser.md) and [baseline](D13-BASELINE.md). Stop after D13 for review and explicit approval before another increment. This is not a declaration that every planned capability is complete. Prior handoff: [HANDOFF-D12.md](HANDOFF-D12.md).

**Radiant Terra** · **Real Estate & Communities**  
**Your next chapter starts here.**  
Client: **Radiant**. Developer: **Inoficia**. Internal project: **M_Inoficia_RL**. Package: **radiant-terra-demo**. Credit: **Designed & developed by Inoficia.** Storage: **radiant-terra-demo:v1**.

## Database-backed customer and staff sign-in

The user-authorised **DB-R01** extension adds PostgreSQL customer accounts, new/existing customer booking, mandatory Aadhaar, optional PAN, dynamic projects/plots and transactional reservations at **http://127.0.0.1:5183/portal**. Both customers and staff sign in. See [database handoff and exact setup](SERVER-BOOKING-HANDOFF.md). Existing D01–D13 screens remain the separate simulated demo; this is not a completed server migration of all departments or a production-readiness declaration. Real identity data belongs only in the authenticated server path after launch controls are approved.

There are no default server passwords. Customers use **New customer** to register, then **Activate account** to verify the emailed code and the registered phone before activation. A staff-created customer follows the same two-verification flow; employees cannot retrieve or hand out activation codes. Aarav/Meera are separate demo profiles. Local login navigation from `localhost:5183/portal` redirects to the configured `127.0.0.1` origin; API origin checks remain enforced, and the demo homepage's browser storage is not moved.

## Run the existing demo locally

```powershell
cd 'D:\Radiant Terra\radiant-terra-demo'
npm ci
npm run dev
```

Open **http://127.0.0.1:5183/**. Existing dependencies are installed; `npm ci` is for a clean checkout/extraction. Node **24.12+** is required (verified with 24.18.0; npm 11.16.0). The commands above start only the demo frontend in that terminal. For the already-configured database installation, prefer `Start-Radiant-Terra.cmd`: it runs `scripts/start-local.ps1`, starts the existing PostgreSQL container and both Node processes in the background, and writes service logs to `verification/local-*.log`. It never automatically installs, migrates, seeds or resets; first setup is in the database handoff. Headless startup: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1 -NoBrowser`. For the production build: `npm run build`, then `npm run preview -- --host 127.0.0.1 --port 5184`. Verification: `npm run check`; focused D13: `node --test tests/administration*.test.ts`.

## Layout-plan visual update (D13-R02)

River Oaks uses a vivid vector palette: green Available, coral Registered, amber Booked, orange Sold, violet Held, golden hatching Restricted, and blue Selected. The colour key inside the plan follows actual statuses and remains visible in the expanded view. Stronger parcel edges and heavier labels retain their SVG sharpness through the existing 100–500% zoom; no raster enlargement or replacement photograph is used. The original photo remains available unchanged. Geometry, inventory, prices and booking rules are unchanged.

The palette lives in `src/site-plan.css`; `src/components/RiverOaksMap.tsx` renders the SVG, status key and zoom controls. Prior muted map overrides were removed from `src/land-power.css`. See [R02 verification](verification/d13-r02-review.md). The pending D13 section-10 review also moved revision-capacity validation before scenario consumption, with isolated regression coverage.

## D13 Administration

Choose **Administration Team (Demo)** through the existing Demo Controls selector. Team Access opens directly; Shared Settings and Administration History are the other two sections. Administration has no department-level customer/document/finance/bank/support/CMS/report access. The directory edits existing fictional staff only. There is no registration, invitation, deletion, credential management, custom role or multi-role assignment.

### Canonical identity and fixed ownership matrix

`src/domain/staffAccess.ts` defines the fixed matrix and immutable original seed identities. `state.staffAccess.staff` is the sole current staff authority. Earlier module `staff`/`profile` fields remain compatibility metadata, never an authorization source. Customer profiles and the selected customer stay separate. The selector returns only active ID/name/role choices. Role assignment opens that role's current landing view, regardless of the staff ID's original department.

| Role ID | Team / owned self-service functions |
| --- | --- |
| inventory-editor | Inventory: existing venture/plot master information and permitted current pricing/status; transaction allocation restrictions remain |
| campaign-editor | Marketing: D03 campaigns and D12 supplementary website content |
| sales-editor | Sales: enquiry/visit/quotation work, eligible-plan selection and limited enquiry-origin bank referral preparation/status |
| finance-editor | Finance: future payment plans, read-only collections, consent-controlled bank coordination; no manual Paid/collection action |
| documentation-editor | Documentation: sample requirements/reviews/agreement summaries and simulated registration/handover |
| support-editor | Customer Support: categories, conversations and purchase-gated venture updates |
| management-reader | Management: existing read-only reporting/export; no operational writes |
| administration-editor | Administration: existing staff access, the three contact-display fields and D13 history only |

Development/IT owns software changes, fixed capabilities, schema/migration changes, new templates/integrations and future production infrastructure. The matrix in Team Access is read-only and grants no cross-department navigation or permissions. Finance/Documentation retain their combined bank/registration responsibilities; no extra roles were added.

A staff record contains stable ID, trimmed name (1–80 characters; Unicode supported, single-line controls rejected), one fixed role, Active status, record revision and access revision. A successful material edit increments record revision once; role/status changes increment access revision once, including compound edits. Name-only changes keep access revision and ongoing unrelated authorized work. Duplicate display names are permitted and disambiguated by stable ID/role. A department can be unstaffed; startup never creates a replacement.

Self-rename is allowed. An administrator cannot deactivate or demote themselves. The latest proposed roster must independently retain an Active Administration profile. Another existing staff profile may be assigned Administration. All safeguards, field allowlists and expected-revision checks apply in services, not just the editor. Valid unchanged saves have no event, revision or scenario consumption.

### Current access, revocation and historical evidence

Protected services resolve the current registry, Active status, fixed capability and original module relationship checks. Invocations capture actor ID/access revision plus profile/view/reset guards; the shared async runtime rechecks before commit and before releasing a protected response. D11 snapshots/downloads, D12 editor reviews and protected print preparation use the same access checks. Access A → B → A and deactivate → reactivate do not revive old work. UI revocation clears protected buffers and returns to explicit active-profile selection; it does not impersonate a customer or choose substitute staff. The selected customer is retained separately.

Current labels follow name changes, but recorded names, roles, IDs, owners and timestamps never get rewritten. D13 history records the latest authorized **pre-change** actor snapshot; self-rename therefore shows the old actor name and new target name. Source records with only historical actor IDs keep them; permitted views say **Historical name/role not recorded** rather than inventing a past label. Deactivation does not invalidate earlier receipts, reviews, grants, registration/handover or publications.

### Shared contact display

`state.contactSettings` is one singleton with its own revision. Save settings stores all three canonical fields together. Empty/whitespace-only values become null; intentional clears survive reload and migration. The initial source inspection found no suitable global public contacts, so all initial values are null. No private customer/staff contact is copied and fictional examples are help text only.

| Field | Rule |
| --- | --- |
| supportEmail | Nullable trimmed single-email text, max 254; basic syntax only, no DNS/delivery verification |
| supportPhone | Nullable display text, max 32; digits/spaces/parentheses/hyphens, optional leading plus and 8–15 digits; demo format only |
| officeHoursText | Nullable plain text, max 160; no timetable parsing or Open now calculation |

The public `PublicContactPanel` appears once after the global D12 FAQ area and before the unchanged footer (or after browsing when FAQs are absent). Email, phone and hours are plain text: no mailto/tel, external link, transmission, routing, payment or notification behavior. READY exposes current non-null fields; EMPTY means a valid record with three nulls; UNAVAILABLE means a missing/corrupt upgraded record or genuine read failure and offers Retry. Public responses contain only these fields/status and safe revision/reset identity, never staff/history/outcomes. Response ordering checks request/view/reset and settings revision.

Contacts are independent of D12 publication. CMS errors and contact errors remain separate; contact changes do not invalidate CMS review, and CMS replay cannot restore older contacts. No accepted receipt, agreement, bank packet or purchase snapshot receives changing contact information.

### Atomic saves, failures and recovery

`src/domain/administration.ts` implements scoped validation and transitions; `src/services/mockAdministrationService.ts` adds short async latency, editor lifetimes, persistence/recovery and public reads. Staff/settings revisions protect only their own target. Final validation and latest-dataset patch/save run without an intervening await, using the existing coherent single-storage-key boundary (and existing Web Locks where available). No stale editor clone replaces another module's work. Success is displayed only after persistence.

**Next administration action: Success / Failure** appears in Administration Demo Controls. Only a new valid changed staff/settings save consumes it. Failure saves only internal Failed outcome plus one-shot reset to Success; target/access/settings/history remain unchanged. Reads, no-ops, replays, conflicts and other modules consume none. Real persistence errors are reported as uncertain, not a successful change or definitive simulated failure.

Durable operation identity binds actor, action, target, canonical values, expected record basis and reset generation. Transient access/profile/view counters remain invocation guards. Exact authorized replay returns original action/time before today's revision checks and never reapplies old values. Changed material use conflicts. Duplicate in-flight clicks share an operation. A small actor/editor-scoped handle survives navigation/reload: check/resume the same original ID after uncertainty; after a known Failure, deliberately save again with a new ID. Restored current authority may recover genuine committed history with fresh guards, while an old callback remains invalid. A handle is never permission.

### Migration, reset and limits

`administrationSchema: 1` marks first D13 setup. Supported older data contributes its actual staff identities/roles/statuses (missing old Active defaults to the previously selectable state); missing record/access revisions begin at zero. A collision-safe prepared administrator is added only if no valid active equivalent exists. Contacts start from a suitable public global source or nulls; this foundation uses nulls. No historical administrative event/time is invented. Repeated migration preserves current staff assignments/deactivation/contact clears and never restores a department seed because that role is empty. Missing/corrupt already-upgraded structures are diagnostic, not reseed instructions; current protected access fails closed while independent public/customer areas retain their own rules.

Explicit Reset Demo uses fresh copies of immutable original seeds, restores original staff roles/statuses and null contact defaults, clears D13 events/outcomes/handles and restores Success. It advances reset generation and invalidates old requests, previews, reports/downloads and public responses. Reset is never an automatic repair for an access failure.

This remains a **single-browser simulated-profile/localStorage demo**. Role switching is a demonstration, not production login, tamper resistance, server authorization, privacy/financial certification or cross-device coordination. Existing storage-event synchronization and optional same-origin Web Locks are retained; no new distributed multi-user guarantee is claimed. Native printer output, exhaustive assistive-technology testing, physical mobile devices and production/security integration certification were not run. The existing large-bundle advisory remains. No module beyond D13 was implemented.

### Maintenance locations

- Current registry/matrix/seeds: `src/domain/staffAccess.ts`; D13 contracts/transitions: `administrationTypes.ts`, `administration.ts`.
- Coherent store/migration: `src/persistence/demoStorage.ts`; async Administration: `src/services/mockAdministrationService.ts`; shared access cancellation: `mockRuntime.ts`; protected print: `protectedPrint.ts`.
- Staff UI: `src/components/Administration.tsx`; active selector: `DemoControls.tsx`; shell revocation/landing: `App.tsx`, `Header.tsx`.
- Public contacts: `src/components/PublicContact.tsx`, placed in `PlotBrowser.tsx`; resolver: `administration.ts:publicContact`.
- D12 defaults/assets remain `src/data/websiteDefaults.ts`; public CMS resolution remains `websiteReads.ts:resolveWebsitePublic`; FAQ/presentation remain `WebsitePresentation.tsx`. Source ownership is unchanged.

## D12 Website Content

Select **Marketing Team (Demo)** in Demo Controls. Campaigns remains the landing view; **Website Content** is beside it. The title is **Website Content | Radiant Terra**. Fixed brand, **Your next chapter starts here.**, **Designed & developed by Inoficia.**, and Demo / Simulated remain outside editable copy.

Only supplementary presentation belongs to D12: one global Homepage family (including the only global FAQ list) and one fixed family per existing venture. Inventory retains venture identity, locality and short description. Existing offer/pricing/availability components stay live; CMS versions contain no prices, customer context, payment terms or campaign attribution. D10 support/project updates remain purchase-gated, and D11 business populations exclude CMS activity.

**Edit content** loads the current Draft, Published payload, or genuine never-published code defaults without writing. **Save & preview** saves canonical plain text and reads that exact saved revision; **Publish** is an explicit separate action. Drafts may be incomplete; publication requires heading/introduction and complete retained rows. Highlights (0–3), image, CTA and Homepage FAQs (0–6) are optional. Text is trimmed at its boundaries, while internal whitespace/newlines are preserved and rendered literally. FAQ questions compare after trimming and case-insensitive `en-IN` lowercasing; new IDs are allocated by a successful save and retained in corrections. Duplicate nonblank questions/IDs reject even in drafts.

Only Marketing may read Drafts, saved previews or internal history, and save/publish/discard. These services do not inherit other departments' permissions. Public services accept only supported family/venture scopes and return minimal PUBLIC DTOs. STAFF_PREVIEW state and review descriptors are confined to one editor/profile/reset lifetime. Published payloads are immutable; correction saves leave the earlier publication visible, and publication switches pointers/supersession/history/outcome together. Discard retains an unpublished internal record and leaves public content unchanged. No unpublish, rollback, deletion or scheduled publication exists.

Public resolution has three outcomes: **DEFAULT** only after a validated read proves no publication evidence; **PUBLISHED** for the exact valid current pointer; **UNAVAILABLE** for inconsistent/unreadable evidence. A Superseded version without a current pointer is unavailable, never a reason to restore defaults. Defaults preserve the prior introductory paragraph; absent optional presentation/FAQ regions stay absent. Published empty arrays/image/CTA mean intentionally absent and never merge with defaults. Homepage copy and FAQs use one resolved payload per render. Core navigation, catalogue and normal transactions remain independent of an unavailable supplementary region.

Semantic CTAs are None, Explore Plots, View plots and Enquire; no editable URLs are accepted. Venture CTAs derive their target from the fixed family. Homepage may select an existing venture where needed. Preview actions are inert. Public actions open the existing browse/venture-enquiry flow only; they do not submit or record acquisition. Customer selection, enquiry deduplication, quote reconfirmation, allocation and payment guards continue in their source flows.

The approved image manifest is `src/data/websiteDefaults.ts`: the existing generic community landscape illustration only. The supplied logo/source plan keep their separate purposes. No uploads, generated/fetched media, arbitrary paths, customer documents or external images are accepted. Missing manifest membership makes a publication unavailable. An approved image that fails to load shows accessible descriptive fallback text without changing the verified copy.

**Next website content action: Success / Failure** is independent of every earlier scenario. Only a valid new changed Draft save, Publish or Discard consumes it. Reads, previews, unchanged saves, conflicts and exact replay consume none. Simulated failure commits only technical failure evidence/scenario consumption; public versions and authoring history remain unchanged. Actual persistence failure never publishes optimistic in-memory content. Owner/actor-scoped recovery retains the original operation through navigation/refresh; an uncertain result is checked before another action. A known failure deliberately retried uses a new operation ID; exact replay returns original evidence without reinstalling superseded content.

`websiteContentSchema: 1` marks additive D12 migration under the original store key. Older data with neither D12 marker nor state gets empty collections once. Existing D12 state is retained; missing state after upgrade is a scoped diagnostic rather than reseeding. Reset clears D12 to true never-published defaults with the existing reset generation. Reads and authoring do not create customer business events. Final checks/write use the existing synchronous single-runtime save boundary and optional browser Web Locks; this is not production authentication, server authorisation, multi-device transaction safety or a deployed CMS.

Baseline and source ownership: [D12-BASELINE.md](D12-BASELINE.md). The baseline records the earlier Land Power display identity; D12 applies the later exact Radiant Terra instruction to current presentation without rewriting captured historical receipts/summaries.

| D12 field | Bound / rule |
| --- | --- |
| Heading | 1–120 characters at publication |
| Introduction | 1–600 Homepage; 1–800 venture |
| Highlights | 0–3 ordered items, each 1–100 when present |
| Image | Approved fixture ID only; alt text 1–160 when selected; None omits both |
| FAQs | Homepage only, 0–6; question 1–120, answer 1–600 at publication |
| CTA | Fixed semantic action; current valid venture only where required |

Supplied draft values always satisfy type/length/reference rules; missing required copy and incomplete FAQ rows can be saved and reviewed. Publication validates every retained row without silently dropping content. Saved values, including intentional empty optional arrays, are the preview/publication source. Actual save/publication/history times come from the system clock and display in **Asia/Kolkata (IST)**; replay retains original times.

Maintenance map: `src/data/websiteDefaults.ts` holds the genuine pre-publication defaults and approved asset manifest; `src/domain/websiteReads.ts:resolveWebsitePublic` owns DEFAULT/PUBLISHED/UNAVAILABLE validation. `src/components/WebsitePresentation.tsx` provides shared fixed templates and separately guarded public reads. `PlotBrowser.tsx` composes one Homepage result for hero/FAQs and an independent exact venture result beside live D02/D03 components. `websiteNavigation.ts` validates semantic destinations. `WebsiteContent.tsx` owns only the Marketing editor. `websiteMutations.ts` and `mockWebsiteService.ts` use the existing durable store, not a second CMS database. `websiteContentSchema` migration is in `websiteState.ts`, invoked by `demoStorage.ts`; reset starts empty via `booking.ts:newState`.

Private editor lifetimes are recreated on React effect setup and invalidated on cleanup, scope/editor exit, profile change and reset. Public reads use separate request sequence, exact scope, reset and publication-generation guards. The reviewed CMS fingerprint excludes live operational changes; those widgets retain their own current-source validation. No private preview is converted into a public cache entry. Dirty navigation captures its intended destination before requesting discard, avoiding a stale controlled-select value.

D12 verification: **572 tests passed, including 31 focused D12 cases; lint, TypeScript and build passed**. [Acceptance](ACCEPTANCE-D12.md) records **43 Pass, 0 Fail, 1 Not run in full** (approved-image network failure rendering); core workflows and preservation passed. Browser desktop/390 px, keyboard, failed Publish/retry, correction/discard, saved refresh, live source changes and enquiry prefilling were exercised. Faults, races, reset and malformed records use isolated controlled fixtures. The pre-existing bundle-size advisory remains. Actual concurrent multi-tab authoring, OS printing, exhaustive assistive-technology/browser testing and production integrations are not claimed.

## Previous D11 capabilities (preserved)


Designed & developed by Inoficia.

## D11 Management

Select **Management Team (Demo)** in Demo Controls. **Management | Radiant Terra** provides four headline cards and one reusable report surface. Current position and Period activity are separate modes. The Management role (`management-reader`) can read these purpose-built reports across configured demo ventures; it inherits no department writes or broad source-record browser. Other profiles cannot capture, access, drill into or export its snapshots. The local simulated profile selector is not production authentication.

Start locally with Node >=24.12.0 and npm >=10:

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm ci # only for a fresh checkout/extraction without installed dependencies
npm run dev
```

Open http://127.0.0.1:5183/#management and select Management in Demo Controls. Use the same origin to retain browser data. `npm run check` runs lint, tests, TypeScript and production build. `npm run preview` serves the built app at http://127.0.0.1:4183/ . Port 5173 remains reserved for the separate application. Dependencies and lockfile are unchanged.

### Report definitions and source map

| Report / metric | Unit and authoritative evidence | Missing-data rule |
| --- | --- | --- |
| Inventory / Available to book | Distinct plot ID; D01/D02 `statusFor` plus confirmed allocation evidence | Stored Available alone is insufficient. Recorded statuses and allocation conflicts are separate; unsupported/duplicate identities need review. Seeded Booked plots create no purchases. |
| Confirmed purchases / accepted sale value | Distinct legitimate booking; `confirmedBookingEvidence`; accepted price snapshot independently checked | Contradictory owner/property/confirmation links are quality issues. Later collection damage does not erase a valid original purchase or known sale value. |
| Collected / outstanding / dues | Existing D07 `collectionProjection` and D05 `purchaseSchedule`, evaluated at the captured IST date | Complete financial evidence required per purchase. No deposit salvage from a contradictory later ledger; no clamping or invented allocation. |
| Sales enquiries | Distinct D04 enquiry with immutable source context and validated one-to-one booking link via `sourceOwner` | Unsupported Converted flags become needs-review. No plot and direct bookings remain valid distinct cases. |
| Purchase progress | One purchase; D06 `documentCase` / `readiness`; existing D09 frozen-evidence validation through `narrowRegistration` | Unassigned is pending, malformed required evidence unavailable. Current follow-up may coexist with recorded registration, staff handover and acknowledgement. These counts overlap. |
| Purchase-linked banks | Distinct referral through `validatedPurchaseBankStatuses` and D08 canonical links | Unlinked enquiries are outside population. Supported same-bank alias conflicts retain both IDs and a conflict label. Invalid source links remain quality issues. Legacy assistance is not submission. |
| Support | Distinct request; D10 `validateSupportRequest` and immutable booking/category snapshots | Open work = New + In progress + Awaiting customer; Resolved awaits customer decision; Closed requires closure evidence. Messages and resolution cycles add no requests. |
| Marketing | Three distinct concepts: current D03 configuration, D04 captured acquisition, accepted booking offer | Group by stable IDs. Historical labels/revisions/venture context survive campaign edits or absence. Unattributed, explicit No offer and unknown historical offer evidence stay distinct. |
| Period bookings / collections | Original confirmation events / unique successful payment events of complete-financial-valid purchases | Missing/invalid dates and unsupported future events are disclosed, not assigned to a guessed period. All payments of an inconsistent purchase are excluded with coverage. |

For D07, total collected counts the original successful booking payment once plus unique valid subsequent collections; allocations/receipts are evidence, not additional cash. Outstanding includes future rows. Overdue compares positive outstanding rows before the captured IST date, due today equals it, and currently due sums those two. Zero/paid rows add no dues. A positive valid legacy balance without a schedule remains known outstanding with unavailable timing. A fully covered small sale has zero dues and No instalments required. One paise outstanding is not settled. Bank reports, documents, milestones and Support actions add no money.

Each financial metric shows selected eligible purchases, covered/unavailable counts and the exact covered sum. Nonempty with no coverage is Unavailable; an empty population is No purchases with a valid zero. Partial zero remains labelled partial. Collected/outstanding share the complete-financial cohort; accepted value can cover more purchases and due timing fewer. Reconciliation uses **only the same complete-financial cohort**. Integer-paise sums use overflow checks before formatting. Unscoped identity issues appear in All ventures without guessing venture membership.

Acquisition groups show **Currently linked confirmed purchases**, not conversion activity in a historical period. A later D04 link changes that current relationship only. Accepted-offer usage is independent of acquisition. No spend, visitors, ROI or conversion-rate statistics are fabricated.

### Snapshot, dates and safe reads

`ManagementSession` captures the canonical saved dataset once after the shared 850 ms mock delay and one evaluation instant, then builds immutable allowlisted DTOs. Snapshot ID, capture instant, IST date, source revision, permitted ventures and coverage stay in memory. No copied ledger, generated report, business outcome or customer event is persisted. Report/venture/search/status/sort/page changes and drill-down reuse that global snapshot. Table totals are labelled separately from unchanged venture-wide cards. Child joins cannot multiply purchases.

Initial entry and explicit Refresh are distinct. Only **Next management refresh: Success / Failure** on an eligible explicit Refresh consumes the D11 control. Failure resets that technical setting once and retains the last accepted snapshot/capture time with a failed-attempt notice. Duplicate in-flight refreshes coalesce. A successful refresh replaces the whole snapshot. Without a snapshot, failure shows unavailable, not zero cards. Missing/unreadable saved storage is never silently reseeded by reporting. Existing department scenarios and business histories stay unchanged.

Profile switches (including away/back), Management exit/re-entry and Reset invalidate the session and old IDs. Query generation separately cancels obsolete derivations, details, refreshes and export preparation; initial loading restarts for the current query when necessary. Final download checks both current invocation context and accepted snapshot identity. Source changes do not mix new cards into old rows; source-revision or IST-day changes prompt Refresh. A 30-second UI clock checks only staleness, never fetches or updates business data.

Period mode has **exactly two reports**, defaulting to the captured IST month through the captured date. Strict real Start/End dates use inclusive IST midnight at Start and exclusive midnight after End, independent of browser timezone. Current position ignores these dates. Activities are validated against the currently captured evidence, **not historical as-of reconstruction**. A later inconsistency can change which older payments qualify. Confirmation/payment times, not link/edit/replay/print/due dates, determine the period. Undated payments are separate coverage issues even when current monetary evidence is complete. Editing dates disables Refresh/export until valid dates are applied.

Reporting DTOs expose fixed business columns only. They exclude contact details, document/sample contents, agreement Drafts, bank packets/grants/queries/disbursement figures, Support conversations/resolution text, private notes, raw completion evidence and recovery/audit internals. Detail stays inside D11. Source validators inspect evidence internally without returning those source objects.

### CSV layout and text policy

**Export displayed snapshot** downloads every matching row in the stable selected sort, ignoring pagination. It uses the accepted snapshot and current validated filters; it does not fetch fresher data. UTF-8 CSV has nine fixed label/value context rows, one padded **Report data** separator, exact displayed business-column headers, then business rows. Every row has the same field count. The preface is metadata, not business data. Empty exports contain context/header and zero business rows. Capture time and actual export time are distinct and explicitly IST. Filenames use fixed report keys, validated scope IDs and timestamps.

INR columns serialize exact paise as decimal amounts with two digits and no grouping. Unknown amounts are Unavailable with coverage, never zero. All cells are quoted, embedded quotes doubled and CRLF used between records; Unicode, commas and embedded newlines are preserved. Untrusted text beginning with `=`, `+`, `-`, `@`, corresponding full-width forms, or control/ignorable prefixes (including after whitespace) receives the visible export-only **[text] ** marker. Numeric-looking text receives the same protection; only validated typed numeric amounts are formatted as money. Source/UI content stays unchanged.

Boundary references: [OWASP CSV Injection](https://community.owasp.org/attacks/CSV_Injection) and [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180). Independent parser round-trips and the Chromium browser download were tested. Native Excel/LibreOffice import, editing and save/reopen behaviour were **not run**; no universal spreadsheet-safety guarantee is claimed.

### Migration, repairs and limits

D11 adds the stable Management identity and versioned technical configuration only when absent, within **radiant-terra-demo:v1**. Compatible settings/unknown fields and D01–D10 evidence remain. Repeated migration creates no transactions, reports, attribution, dates or milestones. Reset restores the existing seed contract plus the D11 default and invalidates ephemeral snapshots. Reporting leaves business records unchanged; controlled tests compare them before/after capture, detail, filtering, refresh and export.

Small prerequisite changes extract confirmed-booking validation and expose the existing narrow completion projection. D07/D05 accept an internal reporting date-coverage mode so unavailable activity timestamps do not falsely erase independently valid amounts; ordinary payment/booking callers retain strict defaults. The store adds a reporting read and an optional require-existing guard for technical updates. D11-specific verification corrected fractional area display and date input event handling. No accepted snapshot or source business data was repaired or rewritten.

Actual verification: **541 tests passed (43 focused D11), lint, TypeScript and build passed**. See [acceptance](ACCEPTANCE-D11.md), [numeric evidence](verification/d11-numeric-fixture.json) and [browser record](verification/d11-browser.md). The existing large-bundle advisory remains (~936 kB minified / ~253 kB gzip). Actual Dubai/UTC browser timezone overrides were unavailable; controlled Node timezone fixtures pass for Kolkata, Dubai and UTC. No production identity, distributed/multi-device snapshot guarantee, financial/legal certification, live integration, load testing or deployment is claimed. Existing participating browser synchronization is preserved; Refresh is required to accept newer evidence.

## D10 support and venture updates

Select **Customer Support Team (Demo)** in Demo Controls to open Requests, Project Updates and Categories. Customers use **My Account / My Purchase / Support & Updates**, including after registration, handover and acknowledgement. Support staff cannot create, close or reopen a request on behalf of the owner. Other departments gain no Support writes. Simulated profiles are not production authentication.

A request requires a legitimate owned confirmed booking and its original successful payment evidence. Documents, outstanding balance, bank stage and registration are context, not eligibility gates. Each genuine operation may create a separate request, even with identical wording. The accepted purchase identity, subject, initial public message and category ID/revision/name/description snapshot stay fixed. Category edits affect future choices only. Six stable categories seed once; Support can rename, activate/deactivate or create categories. Normalised duplicate names include inactive records. There is no deletion or recategorisation.

| Action | Actor | Starting state | Result |
| --- | --- | --- | --- |
| Submit | Owner | New record | New + initial public message |
| Start work | Support | New | In progress |
| Reply | Support | New / In progress / Awaiting customer | New becomes In progress; otherwise unchanged |
| Ask customer | Support | New / In progress | Awaiting customer + public question |
| Reply | Owner | New / In progress / Awaiting customer | Waiting resumes In progress; otherwise unchanged |
| Resolve | Support | New / In progress / Awaiting customer | Resolved + immutable public resolution |
| Close / Reopen | Owner | Exact reviewed Resolved cycle | Closed / In progress with public reopening reason |
| Follow-up | Owner | Prior Closed request, same booking | Separate New request; original unchanged |

Public messages and lifecycle events are append-only, displayed together without duplicated question/resolution content. Public revision protects the reviewed conversation. Close/Reopen also bind the exact current resolution. A later resolution is a new record. Private Support notes are separate, append-only and permitted while not Closed, including Resolved; they do not change public revision, last public activity or sort order. Closed is fully read-only. Actual system instants display in IST; stable sequence breaks equal-time ties. Backwards prerequisite chronology rejects rather than inventing timestamps.

Support sees only narrow context through a validated request: D06 required progress; D07 validated sale/collected/outstanding and availability; actual purchase-linked D08 bank/public stage/update availability; D09 public appointment, frozen registration/handover/acknowledgement and current follow-up. It cannot browse source files, private notes, ledgers, receipts, bank packets or unpublished summaries. Unavailable ancillary data remains unavailable, never zero/complete, and does not prevent valid support actions. Customer endpoints explicitly project permitted fields; private notes, audits and recovery payloads are excluded.

A venture may have several independent update families. Each has at most one Draft and one Published version. Publish freezes content and moves pointers coherently. Prepare correction copies the publication into a Draft; publishing requires a public correction reason and atomically supersedes the old version. Discard affects unpublished work only and preserves internal evidence. No publication deletion, move or withdrawal is provided. Customers with a legitimate same-venture purchase may read Published/Superseded history, including updates published before their booking; multiple purchases do not duplicate the aggregate feed. Drafts/discards stay staff-only. **Target date - Demo** is optional date-only YYYY-MM-DD, rendered without browser-local conversion. Passing a target date changes no business state. Text is escaped plain text; HTML, paths/URLs and attachments are unsupported.

**Services and commit boundary.** D10 reuses the 850 ms typed mock delay, canonical store, persist-before-publish write and shared browser Web Lock where available. Final checks and save are synchronous in the application instance. Operations bind actor, exact parent/child targets, canonical payload, relevant revisions, reset generation and current invocation profile/view context. Public actions, category edits and version edits use their own relevant revisions; unrelated notes/source changes do not cause global conflicts. Reads/previews/printing have no business side effects.

**Replay and recovery.** A business support request ID is distinct from an operation ID. Durable Succeeded/Failed results are authorised and matched before current lifecycle checks. Successful replay after closure/category inactivation/correction returns its historical outcome without rewinding current state. Failed first creation is recoverable through its valid parent. A deliberate retry after a known failure uses a fresh operation ID. Uncertain/lost responses retain the original identity in an actor/context-scoped recovery handle across navigation/refresh. Check this action resolves it before a fresh action; an uncommitted request can be explicitly resumed with original business contents and fresh invocation context. Storage failure never claims success. If even the initial recovery write is unavailable, processing does not begin and the current screen retains its identity. No external side effect exists independently of the coherent local commit.

**Independent failure and invalidation.** Next support/update action affects valid changed D10 writes only. Failure saves the control reset to Success and internal Failed outcome; business records/history/pointers remain unchanged. Reads, invalid/stale calls, no-ops and replay consume nothing. Form text is retained. Profile switches (including away/back), view changes/exit/reopen and Reset invalidate pending callbacks. Protected views clear on profile changes. Durable outcomes remain recoverable only with authorised current context in their original reset generation.

**Migration.** Versioned D10 collections and the category catalogue are added only when absent, in the existing namespace. Existing edited/inactive categories and compatible unknown fields remain. Migration creates no requests, conversations, publications or customer activity. The fictional category seed has its original fixed configuration timestamp; user changes use actual system time. Malformed business identity/status/version evidence is retained and flagged per affected record. Unreadable/unsupported data is retained with a recoverable storage issue, never silently reset. Confirmed Reset Demo restores D01–D10 samples and controls, clears transactions/business histories/outcomes/recovery and advances generation.

D10 never modifies accepted prices, allocation, schedules, source document review, payments/receipts, bank decisions/disbursement, registration or handover. Resolving support is not evidence that another department changed its source record. There is no live messaging, upload, automatic closure, refund, cancellation, SLA/routing engine or deployment. This is a single-browser/local simulated application: Web Locks coordinate participating callbacks where available but do not establish production multi-tab/cross-device financial or conversation guarantees.

The prior D09 handoff is preserved in [HANDOFF-D09.md](HANDOFF-D09.md); its earlier baseline remains in [D10-BASELINE.md](D10-BASELINE.md). Earlier module details follow.

## D09 registration and handover

Documentation's Registration & Handover view coordinates confirmed purchases; the owning customer's My Purchase shows the permitted tracking. Only Documentation can prepare/record registration and staff handover. Only the owner can acknowledge the exact recorded handover. Other roles retain their existing permissions.

Readiness requires valid booking evidence, all current Required D06 samples accepted, and D07's verified **entire outstanding sale balance of zero paise**. Bank sanction/disbursement and D06 agreement acknowledgement do not satisfy this gate. Unknown evidence is a data issue; current follow-up never rewrites historical completion.

Appointments are optional, entered/displayed as IST (Asia/Kolkata) and saved as ISO instants. Registration explicitly resolves a Planned appointment in the same save. Shared handover summaries and completion evidence are immutable; a replacement Draft must be shared/discarded before staff handover. Published versions, staff handover and customer acknowledgement remain independent.

System-generated chronology is validated before a new action saves: preparation cannot predate booking, appointment changes cannot predate their prior change, and registration cannot predate its recorded booking, assigned checklist, Required submissions/reviews or successful collection evidence. Equal instants are valid. Clock rollback rejects the new action without scenario consumption or backdating; an authorised committed retry still returns its original historical result. Impossible chronology in frozen registration evidence is a data issue, not silently repaired. Sharing, handover and acknowledgement retain their prerequisite-time checks.

D09 adds empty collections to the same browser dataset. Reads and booking never create a coordination case; the first explicit D09 action does. Immutable internal Succeeded/Failed outcomes retain the original references, versions and timestamps. Authorised exact replay happens before current lifecycle/readiness checks, including a failed first action with no case. An explicit retry after a known failure uses a new request identity; changed contents under the old identity conflict. The separate **Next registration/handover action** setting applies only after valid changed-action checks. Failures save technical outcomes but no business case, completion or public event. Private notes, discarded Drafts, preparation/audit metadata and raw evidence stay outside customer responses.

**D09 recovery and concurrency.** A small actor/purchase-scoped recovery handle is saved before the mock delay. Check this action resolves the original result after navigation/refresh; an uncommitted request can be explicitly resumed unchanged under the current authorised invocation, or cancelled after checking it. Unresolved/unavailable results block a fresh action. A storage exception is Result not confirmed, never fabricated success or definitive failure. If even the recovery-handle write is unavailable, processing does not start; the current screen retains the identity for checking/retry. There is no external effect independent of the coherent local save. Historical replay reloads current information rather than replacing it with an old projection.

The active view has an ephemeral generation and cancellation signal. Leaving/switching invalidates its requests before paint; A → B → A and closing/reopening A cannot revive an old invocation. Response and recovery state belong to that view instance. Profile-switch counters (including away and back) and reset generation additionally invalidate old callbacks. A committed result remains recoverable by the original identity under fresh authorised context; invocation counters are not permanent terminal-result identity. Final checks and persist-before-publish use the existing store and shared cross-module Web Lock when available, with no await between validation and write. Appointment/case lifecycle, handover-family/version and exact acknowledgement evidence have scoped checks. Private notes are append-only immutable records with their own stable identity/revision; adding one does not change the lifecycle revision or overwrite another note. No-change returns retain replay metadata without consuming a failure setting or adding success history. Existing P10 success outcomes keep their original content; missing recovery collections are added repeatably without inventing past failures.

**Independent D09 failure control.** Demo Controls contains one **Next registration/handover action: Success / Failure** setting, covering explicit preparation, notes, appointments, registration, summary creation/save/share/discard, staff handover and customer acknowledgement. A valid compound action consumes it once. Simulated failure restores Success and persists only technical failure/recovery metadata; it leaves all business records, pointers, public history and other scenarios unchanged. Reads, previews/prints, existing-record returns, replays and invalid/stale/unauthorised actions consume nothing. Safe input remains available for an explicit new retry. Confirmed Reset Demo restores the established D01–D09 seed, clears D09 outcomes/recovery and all mutable demo records, and advances the reset generation; old callbacks cannot restore them.

**Conservative D09 migration.** The existing `radiant-terra-demo:v1` dataset receives empty, versioned coordination collections only when absent. Loading, refresh and ordinary booking create no D09 case, preparation event or milestone timestamp. A genuine saved case keeps its IDs, assigned evidence, appointments, summary versions (including private discarded Drafts), staff handover, acknowledgement and request outcomes. No current checklist or plan is attached to a legacy purchase to satisfy readiness. Appointment cancellation and completion actions leave inventory allocation, accepted terms, Sales conversion, document decisions, collection evidence and bank reporting unchanged.

Compatible saved purchase/snapshot extensions are retained during validation. Explicit legacy registration/handover completion indicators on purchases or coordination cases are not completion evidence: without the matching frozen record chain, D09 shows **Data needs review** and blocks new coordination writes. Neutral flags and free text do not invent completion. Raw legacy values remain saved for investigation and are excluded from D09 customer projections. Duplicate cases, contradictory owners/property links, orphan records and corrupt completion evidence are preserved and flagged; no owner is selected or record merged automatically. Unsupported/unreadable saved structures retain their original storage bytes with a recoverable blocker, never an automatic reset. Historical records still undergo the normal frozen-content validation; live readiness cannot replace them.

The preservation suite uses isolated legitimate D01–D08 records, including inventory/campaign edits, a linked Sales conversion/shared quotation/planned visit, accepted schedule, reviewed samples, shared agreement/acknowledgement, two instalment collections/receipts and a sanctioned referral with an informational disbursement. Repeated migration and reload preserve their business content. The final **464-test** run also exercises section 15's complete pending-purchase/reschedule/collection/registration/handover sequence, post-acknowledgement sample replacement and another purchase's failure/retry. This remains a simulated-role, single-application browser demonstration with fictional samples, no legal registration/possession certification, no real slot reservation and no production financial or multi-device guarantees. Actual non-IST browser entry, complete interrupted-request browser-refresh recovery and native printer/PDF output remain unrun; their controlled service/timezone/ownership checks pass. Current evidence is in [ACCEPTANCE-D09.md](ACCEPTANCE-D09.md).

## Run locally

Verified Node **24.18.0**, npm **11.16.0**. Existing requirements: Node >=24.12.0, npm >=10. Dependencies and lockfile versions are retained; no new packages/backend were added.

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Open **http://localhost:5183/**. If already running, just open the URL. A fresh extraction requires `npm ci` first. The existing `Start-Radiant-Terra.cmd` also starts it. Keep the terminal running. Port **5173 remains untouched** for Msol/MsolRAG. `localhost` refers to the computer running the server; this is not a UAT deployment.

| Command | Purpose |
| --- | --- |
| npm run dev | Development server, strict port 5183 |
| npm run build | TypeScript and production build |
| npm run preview | Built output, strict port 4183 |
| npm run lint | ESLint, zero warnings |
| npm test | D01–D09 regression and focused tests |
| npm run typecheck | TypeScript only |
| npm run check | Lint, all tests and build |

## D08 Bank & Loans

Finance has **Bank & Loans** beside Payment Plans and Collections. Sales opens referral preparation from an existing enquiry. Customers open the same source-linked referral from My Enquiries or My Purchase. Existing direct booking and instalment payment remain independent of loan/referral progress.

**Routes and roles.** HDFC Bank and IDBI Bank are visibly **Demo routing**. These are fictional internal routes, not verified bank products, interfaces, approved checklists or endorsements. Finance prepares and coordinates, sends already authorised packages, records private coordination notes, links eligible purchases explicitly and refreshes simulated bank status. Sales prepares enquiry-origin public text/context and sees scoped progress; it cannot choose protected attachments, authorise, submit or choose bank decisions. Only the owning customer authorises exact content and selects new protected samples. Other staff gain no D08 access.

**Origins and duplicate protection.** An immutable enquiry or payment-backed confirmed booking determines ownership and property context. No enquiry/booking/case is fabricated. Per-source-and-bank duplicates return the existing reference without overwriting typed text. Known Sales links and explicit referral purchase links are aliases. If a later Sales link reveals two earlier same-bank referrals, both survive with a Related referral conflict; new ambiguous initial sends/linkage are blocked, while submitted cases can continue independently. Finance linkage never performs Sales conversion or changes submitted packets.

**Exact packages and samples.** Material saves create immutable public payload versions. They contain prepared contact/property information, the selected route, a positive integer-paise requested amount, public note and up to five explicitly selected fictional samples. An enquiry can include a referenced saved Shared quotation as indicative context; a purchase uses accepted figures and labels its original balance **Balance at booking**. Separate live collection totals never silently enter a packet. Refresh from source is explicit. The owner selects allowlisted generic fixtures before booking, or exact current/historical owned D06 submission versions for the linked purchase. Replacement does not change old disclosures. Finance previews only currently owner-authorised or actually submitted samples and may reuse previously disclosed samples in a response; Sales has no document browser.

**Authorisation and queries.** An initially unchecked control authorises only the displayed version, bank, samples and wording. Authorise for Finance sends nothing. Authorise & submit combines the customer's action with one simulated send. Material changes need a new grant. Withdrawal applies only to the particular unsent package, including an unsent query response after the initial referral was sent. A failed send retains valid authorisation. Query answers require their own exact authorisation; initial authorisation is never blanket permission.

**Stages and amounts.** Draft → Submitted → Under review → More information required → Under review, followed by Sanctioned or Declined. Only the mock adapter's validated events make bank decisions. A sanction is positive and at most the requested amount under a clearly labelled demo rule. Bank-reported disbursement starts **Not reported** and, after sanction, is a strictly increasing cumulative amount within the sanction. It is informational: it creates no payment, receipt, allocation, Paid flag, balance reduction, registration outcome or document approval. Each route retains its own outcome.

**Controls, retries and storage.** Next bank request controls valid new initial/response sends; Next bank update controls explicit Refresh bank status with stage-appropriate sample question/reason/amount inputs. Other department scenarios remain independent. No change and Unavailable refreshes preserve last known bank information. Exact successful/failed request replay returns the original outcome before current lifecycle checks. A deliberate retry after known failure uses a fresh request; an uncertain result retains the same actor-scoped recovery handle through navigation/reload and blocks an additional send until resolved. Validation and replay consume no scenario. Final checks and the coherent save are synchronous within this application instance; success appears only after persistence.

**Mock adapter and ordering.** `mockBankAdapter.ts` uses typed internal request/acknowledgement/event envelopes, not HDFC/IDBI API specifications. Only the exact authorised public snapshot enters a submission envelope. Events correlate referral, route, demo bank reference, submitted packet version and query/response where applicable. Initial acknowledgement starts sequence 1; each accepted update or response acknowledgement advances that same sequence. Identical replay is harmless, older events cannot regress state, and changed IDs, sequence gaps or invalid transitions reject. There are no real endpoints, credentials, bank SDKs, webhooks or background polling. See [TECHNICAL-D08.md](TECHNICAL-D08.md).

**Migration and limits.** D08 adds empty collections and two stable routes once to the same saved dataset. Existing Demo Bank A/B assistance, timestamps and Pending history remain unchanged and are labelled historical interest, not authorisation or submission. Booking does not create a referral automatically. All earlier prices, schedules, receipts, collections, quotations, documents and acknowledgements remain intact. Unknown compatible root fields are retained; unreadable/unsupported data is kept with a recoverable error, never silently reset. Reset Demo explicitly clears D08 records/recovery and invalidates pending work. This remains browser-local simulated roles, with no production authentication, cross-device coordination, production-safe multi-tab financial locking, external bank side effect, consent certification or real document storage.

## Profiles and navigation

- **Aarav Demo**, aarav@example.test, +91 00000 00001.
- **Meera Demo**, meera@example.test, +91 00000 00002.
- **Inventory Team (Demo)**: existing venture/plot editors.
- **Marketing Team (Demo)**: existing campaign configuration.
- **Sales Team (Demo)**: enquiry list and one detail panel for follow-up, visits, quotations and verified links.
- **Finance Team (Demo)**: Payment Plans, read-only Collections and Bank & Loans coordination; it cannot authorise for customers or initiate their payments.
- **Documentation Team (Demo)**: Documents cases and venture checklists; fictional sample review and demo summary publication.

Choose staff roles in **Demo Controls**. View customer site restores the prepared customer and relevant venture/plot. Staff identity never becomes a booking customer. My Account has **My Purchase** and **My Enquiries**. Direct Book Plot remains available without an enquiry, visit or quotation.

## Retained customer and Sales behaviour

**Capture.** Enquire from a venture or selected plot; prepared contact details are editable only for the enquiry snapshot. Staff explicitly chooses an existing customer. Customer ownership and venture/optional plot target are fixed after creation. Duplicate New/In progress interests return the existing reference while keeping entered text unsaved; Open existing enquiry and explicitly Add message to append it. Names, email and phone do not determine ownership.

**Progress.** New advances to In progress only after successful changed sales follow-up, visit management or quotation activity. Messages alone do not advance it. Closing requires an internal reason, clears the active task/date and cancels a Planned visit in the same update. Reopen restores only In progress. Converted is derived from a verified confirmed booking and is terminal for enquiry follow-up, new visits and quotation generation.

**Visits.** One Planned visit per enquiry; reschedule it instead of adding another. All entry/display uses **Asia/Kolkata, explicitly IST**, stored as UTC ISO timestamps. New/rescheduled times must be future; completion requires the scheduled time to have arrived. Cancel requires an internal reason. Completed/Cancelled history is retained. Conversion leaves an existing Planned visit intact and permits its normal reschedule/complete/cancel operations. Date-only follow-up and overdue labels use the IST business date. No calendars or reminders are created.

**Quotations.** Generate only for an Available, unallocated plot. A plot enquiry fixes the plot; a venture enquiry offers a plot selector. One Draft replacement and one current Shared version are enforced at commit. Draft refresh updates only the unshared snapshot. Share in My Account is the sole sharing action. Sharing stale terms requires Refresh from current data and another explicit Share; an unavailable plot blocks generation/sharing. Replacing Shared creates a new document revision; successful sharing atomically supersedes the old version. Previously shared documents and their figures remain readable/printable.

**Pricing.** River Oaks prices use the supplied SUDA square-yard area and existing effective rate (seed ₹6,500/sq yd). Base = area × rate; the single active campaign discounts the base only; fixed premium is added. Booking = min(₹50,000, sale amount); balance = sale minus booking. Integer paise, area precision of six decimal square yards, half-up rounding are retained. No active campaign means zero discount. Shared quotations are indicative: no price lock, reservation, negotiated price, tax, EMI or statutory-charge calculation. Other charges excluded / not modelled in this demo.

**Booking and conversion.** Continue to booking loads current terms into the existing booking panel and explains changes from the saved quotation. Validate current customer, enquiry, current Shared quotation (if supplied), price, offer and allocation before payment. Successful payment and both enquiry/purchase relationship links, conversion, events and cleared task/date are one coherent write. A stale/closed/superseded context never silently becomes an unlinked booking. Sales may explicitly Link confirmed booking only to an eligible existing payment-backed purchase with matching customer/venture/plot and no prior enquiry claim. Linking does not reprice, allocate or create payment. One booking per enquiry and one enquiry per booking. The actual link time is recorded.

## Private versus customer-visible information

Customer services explicitly project owned enquiry context/messages, controlled progress/events, public visit details, previously Shared/Superseded quotations and linked purchase ID. Every direct enquiry/visit/quotation/print lookup checks ownership and parent-child relationships. Draft replacements are excluded, and a Superseded label alone does not establish publication. Internal notes, task instructions, private cancellation/closure reasons and unfiltered history are excluded. Existing inventory/marketing and bootstrap reads strip Sales business records. Browser storage itself is not a security boundary.

**Source attribution** records Customer website or Sales entry and the original context. Campaign acquisition is captured only when the entry action explicitly supplies a valid campaign context. Ordinary enquiry buttons record no acquisition campaign. A later quotation/booking discount is separate and is never used to guess the enquiry source.

## D05 payment plans

Choose **Demo Controls → Enter Finance Team (Demo)**. One list and editor manage Draft, Active and Retired versions. Finance cannot edit inventory prices, campaigns, purchases, payment records or accepted schedules. Sales can choose an eligible Active plan in a quotation; customers can choose one in the existing booking panel.

**Templates and defaults.** Each family has at most one editable Draft and one Active version. Incomplete Drafts need a name; supplied values must still be valid. Activate requires 1–12 named rows, explicit existing ventures, positive percentages totalling exactly 100%, and non-negative integer calendar-day offsets in strictly increasing saved order. Percentages have at most two decimal places (integer basis points). Activate can save/publish the Draft and explicitly assign defaults in one action. Active/Retired versions are read-only. Create revision copies the latest published terms, or opens an existing Draft. Publishing it atomically retires the old Active version.

Defaults identify one eligible Active version per configured venture. If activation/retirement invalidates a default, explicitly choose a remaining eligible replacement, or explicitly clear it when none remain. Valid existing defaults remain. A changed default does not replace a customer's still-valid reviewed choice. Plan IDs/system timestamps and grouped history are collapsed; editable rule order is the saved order.

**Exact amounts.** Existing canonical sale pricing is unchanged. Booking payment B = min(T, ₹50,000); instalments allocate only R = T − B. Largest-remainder allocation uses BigInt products: floor each R × basis-points / 10,000, distribute remaining paise by largest fractional remainder, and break ties by saved row order. Rows sum exactly to R; B plus rows equals T. Preview, quotation and acceptance share this calculator. Example: ₹9,50,000 remaining at 20%/30%/50% gives ₹1,90,000/₹2,85,000/₹4,75,000. A one-paise 50/50 balance gives 1/0 paise; the zero row is **No amount due**, never Paid.

**Dates.** A successful commit captures one confirmation timestamp and its **Asia/Kolkata** business date. Add calendar days to that date, including zero for the same date; no holiday or monthly rules. Store date-only due dates and the IST anchor. Booking shows today's IST dates as a preview. Crossing IST midnight refreshes terms and requires confirmation before payment. Completed-request retries retain their original dates. Read-only timing updates when the purchase is opened/refreshed and at IST date change while the page remains open.

**Quotations and booking.** Only new or explicitly refreshed Sales Drafts get plan content. Shared/Superseded snapshots retain their original terms; historical documents do not acquire a plan silently. Sales shares relative days after booking, not accepted due dates. Share rechecks price, plan version/eligibility and explicit no-plan state; legacy unreviewed Drafts require Refresh. Customer booking carries a quoted exact version if still valid, otherwise asks for refreshed review. No enquiry is required. One Confirm Demo Booking accepts the current price, separate deposit and displayed schedule. Changed plan, price, date or enquiry context creates no transaction and consumes no payment scenario.

On success, exactly one deep-copied accepted schedule (or explicit no-schedule reason) is saved with booking/payment/receipt/events/allocation and optional enquiry conversion in the same write. Failures create no schedule. Successful request replay precedes today's plan/date checks.

**Distinct missing/zero states.** Eligible choices but no valid default: **Choose a payment plan**, with an explicit selection required. No eligible Active plan and a positive balance: **Payment schedule not configured**, while the existing booking payment can proceed after reviewing that condition. A selected plan becoming invalid cannot silently disappear. Zero remaining balance: **No instalments required**, no rows. Older purchases without accepted schedules remain unconfigured; no default is attached or backdated.

**My Purchase.** Show the recorded booking payment separately, accepted plan/version and original amounts/dates, paid/outstanding values, earliest positive outstanding row, and amount currently due. Unpaid/Partly paid/Paid requires explicit valid successful-payment allocation evidence. D05 configuration creates no instalment payments or allocations; D07 adds the explicit customer collection action described below. Future dates do not imply payment. Positive outstanding rows are Upcoming, Due today throughout the IST date, or Overdue afterwards. Zero and fully paid rows are excluded from due totals. Unknown legacy schedules show **Not available** for next/current dues, rather than zero. Owner and parent-booking checks apply to schedule endpoints; Finance configuration remains separate from the read-only D07 Collections tab.

D07 adds Pay next instalment for the owner only. No Mark paid, reschedule, accepted-schedule amendment, extra discount, interest, fee, EMI or reconciliation control is included.

## D07 collections and customer instalments

**Navigation and permissions.** Finance retains Payment Plans and opens **Collections** at the same level. Search accepted customer/booking/plot details, filter venture or collection state, and open one read-only detail panel. Finance can inspect the original booking payment, accepted schedule, successful collections, failed attempts and receipts. It cannot initiate payments, mark rows Paid, enter offline collections or edit accepted terms. Only the owning customer can use **My Account → My Purchase → Pay next instalment**. Other staff gain no collection access. Direct purchase, attempt, payment, allocation, outcome and receipt reads verify owner/role and exact parent relationships. Explicit response projections exclude private Sales/Documentation data, configuration Drafts and recovery payloads.

**One row per confirmation.** The earliest positive-outstanding accepted row is payable for its entire residual. Saved due-date order and row order determine the next row. The panel loads accepted purchase, row, date and read-only amount automatically. Early payment is allowed with **Not yet due**. Confirm demo instalment payment creates one simulated payment; no credentials, amount editing, row skipping, combined payments or automatic follow-on payment are provided. A successful save refreshes balances and offers its receipt. Another row always requires another explicit confirmation. Missing schedules have no payment action; zero rows remain **No amount due**.

**Authoritative amounts.** For accepted sale T, original successful booking payment B and original remaining balance R = T − B, accepted row amounts sum exactly to R. Row collected C is the sum of unique valid successful allocations; outstanding O = original amount − C. Total collected = B + sum(C), sale balance outstanding = T − collected = sum(O). The booking payment is counted once and never allocated to these rows. An allocation attributes a payment; it is not a second payment. D07 transaction, allocation, receipt, terminal outcome and success event must all agree. Existing compatible genuine partial evidence is preserved; the next action pays its full residual. Money remains integer paise with safe arithmetic. No current catalogue/template repricing occurs.

**Timing and missing data.** Positive outstanding rows show Unpaid/Partially paid and separately Not yet due/Due today/Overdue using Asia/Kolkata. Overdue, due today, currently due, future outstanding and next amount due remain distinct. IST midnight changes timing only, not an unchanged reviewed payment amount. Fully paid/zero rows do not become overdue. A positive legacy balance without a schedule shows known outstanding, **Payment schedule not configured**, and **Not available** for due amounts. Invalid financial evidence produces **Amount unavailable — payment records need review** and blocks payment without clamping, repairing or inventing evidence. Severe unreadable legacy data retains the existing recoverable storage-error screen and original bytes.

**Coherent outcomes and retry.** Before the short simulated delay, persist an owner-scoped recovery handle with the reviewed exact booking/schedule/row/amount and stable request ID. Final permission, profile-switch counter, reset, accepted financial and next-row checks run against the latest state, synchronously with the write. Success saves one terminal result, transaction, whole-row allocation, immutable receipt and public success event together. Definitive Failure saves only a terminal failed attempt; it creates no collection/receipt and does not change money. Known success/failure retries return the same original outcome before today's next-row/revision/date conditions, without consuming another scenario. Changed business contents under the same ID conflict. After failure, **Try again · review current terms** explicitly loads current terms and creates a new ID only at the next confirmation.

**Recovery.** Closing/navigating/refreshing retains the small handle in the same dataset. **Check this attempt** looks up the owned terminal result first. If none was saved, the customer can explicitly resume the original reviewed request under the current authorised profile invocation or cancel it and review fresh terms. Old delayed callbacks remain invalid after switching away and back. Storage exceptions show **Result not confirmed — check this attempt**, never an invented failure; unresolved recovery blocks a fresh payment for that purchase. No external charge exists independently of the coherent local save. After historical replay, current balances are reloaded.

**Receipts and history.** Each successful D07 payment stores a complete **Demo Instalment Receipt** snapshot, Simulated payment wording, accepted display details/row/date, actual IST-displayed timestamp, payment/booking references, source **Simulated customer payment**, saved branding and exact developer credit. The optional balance is explicitly **Balance immediately after this payment**. Later collections cannot change it. Original booking receipts stay in place. Printing reads the saved receipt and creates no business records. Failed attempts are **Failed — not collected**, with no receipt. D04 quotations and D06 summaries/acknowledgements retain accepted historical content and balance at booking. Collection settlement changes only financial progress.

**Independent scenario and migration.** Next instalment payment consumes only on a valid new processed success/failure and returns to Success in that coherent save. Invalid, stale, unauthorised, replayed and read-only requests consume none. Booking and all configuration/document scenarios remain independent. Additive D07 configuration is created empty only when absent, retaining the same storage key, Finance profile and all prior records. Compatible collections survive repeat loading; no fake payments, schedules or historical receipts are seeded. Confirmed Reset Demo clears these records and recovery handles and invalidates all pending work.

## Documents: fictional samples and accepted-data summaries

**Checklists.** Documentation opens Documents directly. Cases have search, venture/readiness filters and one detail drawer; Checklists is a secondary tab. Each venture has one checklist family with at most one Draft and one Active version. Save incomplete Drafts; publish 1–12 ordered rows with at least one Required item, distinct labels, instructions and supported sample categories. Active/Retired versions are immutable. Create revision copies terms into the single Draft; publish atomically retires the previous Active version. Retiring leaves future cases unassigned until another version is published. Existing assignments never change.

**Cases.** A successful new booking creates exactly one case in the same coherent payment/receipt/schedule/allocation update. It receives a deep copy of that venture's exact Active checklist, or an explicit **Checklist not assigned** state. Document scenario controls cannot fail this booking setup. No case is created from a seeded Booked plot, enquiry, quotation or failed payment. Pre-D06 payment-backed bookings receive empty, unassigned shells with the real migration time. Documentation must explicitly Assign checklist; later publication never silently assigns or replaces requirements.

**Submissions.** Customers use Select sample and Submit sample inside their owned My Purchase. Six allowlisted fixtures provide two fictional variants each of customer details, address details and supporting note. Every preview says **DEMO SAMPLE - NOT A REAL DOCUMENT**. No device upload, real identity document, arbitrary URL/path, blob or base64 storage is supported. Only sample IDs/metadata are saved. Generic bundled sample content is public; contextual records require owner and parent-case checks. This is not secure private file storage.

Every submission/replacement creates an immutable numbered version in Submitted state. Documentation reviews the exact current version: **Accepted for demo** or **Needs correction**. Correction requires a separately labelled customer-visible message; internal reviewer notes remain private. Replacing an accepted sample requires review again. Earlier submissions and their exact review decisions remain readable. Readiness is derived from Required current versions: In progress until all are accepted, then Ready for demo. Optional missing items do not block it; unassigned is not 0/0 complete. Corrupt relationships show a data issue.

**Summaries.** Generate draft explicitly saves a fixed-form **Demo agreement summary**, using accepted booking/customer/plot/price/payment/receipt and schedule snapshots. It never uses today's catalogue, campaign or plan template. All commercial fields are read-only; only a short public fictional explanatory note is editable. No legal clauses, promises, signing or registration document is produced. Positive legacy balances with no accepted schedule remain **Payment schedule not configured**; zero balances need no instalments. Historical balance at booking is clearly separate from today's outstanding balance. Malformed essential financial evidence blocks generation.

Share publishes the exact Draft and supersedes any previous Shared version coherently. A replacement Draft does not replace the current publication until sharing succeeds. Published content, saved labels, dates and notes are immutable. Customers may view/print only their own actually published current/older versions, never Drafts or internal notes. Sharing is allowed independently of checklist readiness.

**Acknowledgement.** Opening/printing does nothing. The owner must view the current version, tick an initially unchecked control and use Acknowledge demo summary. This records only simulated viewing acknowledgement—not a signature, payment, loan approval or registration. Replacement versions start unacknowledged; an old acknowledgement stays attached to its old publication. Share/acknowledgement races and successful retries preserve exact-version history.

Only Documentation has document staff permissions. Inventory, Marketing, Sales and Finance do not gain these controls. Customer responses explicitly exclude private notes/audits and unpublished summaries. Direct-ID preview/print checks enforce both ownership and every case/item/submission/summary relationship, even between two cases owned by the same customer. Profile changes close protected views and invalidate pending work.

## Failure controls and consistency

Demo Controls offers independent **Next booking payment**, **Next instalment payment**, Next inventory save, Next marketing action, Next sales action, **Next finance configuration action** and **Next document action**. Finance controls affect only valid changed configuration writes; quotation operations use Sales and booking acceptance uses Payment. Valid changed sales writes consume the sales setting once and restore Success. Reads, print/preview, validation, duplicates, stale/conflict rejection and no-ops do not consume it. A failed action keeps its draft and changes no business records/history. Enquiry-linked customer booking uses only the payment scenario, never a second sales failure step.

The document setting applies only to valid explicit checklist/assignment, submission/review, saved summary/note/share and acknowledgement actions. It is consumed once and returns to Success. Automatic booking-case creation and controlled migration do not consume it. Reads, previews, printing, rejected requests, existing-record returns and successful replays consume no scenario. A document failure changes no business records/pointers/history.

Stable request IDs, expected parent/child revisions, captured role/profile/reset context and commit-time rereads protect operations. Successful replay occurs before today's lifecycle checks; changed request contents conflict. Storage errors do not show optimistic success. Reload latest retains unsaved text separately; ordinary saves need no confirmation. Dirty navigation and Close use accessible confirmation dialogs. Native page unload uses the browser's standard unsaved-work warning.

## Storage and preservation

Storage remains **radiant-terra-demo:v1** with the existing outer v1 contract. Additive D04 loading adds empty Sales collections to genuine D03 data. D05 adds versioned Finance configuration only when genuinely absent: one explicitly fictional demonstration plan, 50% after 30 days and 50% after 60 days, Active/default for current ventures. This is a future-selection convenience, not Land Power's actual commercial terms. Retired, edited or empty existing Finance configuration is not reseeded. Genuine accepted schedules remain intact; older bookings and Shared quotations receive no invented plan acceptance. It creates no enquiries or conversion history for old bookings. Existing source inventory, rates/premiums, campaign edits/history, purchases, accepted snapshots, payment/receipt/loan references, events and ownership remain intact. Repeat loading is harmless. Unsupported or unreadable data is retained and a recoverable error is shown; no automatic reset/reseed occurs.

D06 adds its independently versioned configuration only when absent: fictional Active checklists for existing ventures, six generic samples and Documentation Team. Legacy confirmed purchases receive at most one unassigned case with a truthful system-init origin and real migration time. Existing checklist retirement/assignment and valid D06 records are preserved; no submissions, acceptance, summaries or acknowledgements are invented. D05 missing schedules stay missing. Representative saved inventory/campaign history, visits, shared quotations, accepted bookings/schedules and independent scenarios are compared before/after migration and repeated loads.

General staff history is bounded to 50 grouped entries. Business messages, notes/task history, visit history, quotation revisions, links, document submissions/reviews/publications/acknowledgements and operation outcomes are retained independently. Explicit confirmed **Reset Demo** restores source inventory and original sample campaigns, demonstration payment plan, fictional checklists and all roles, clears demo sales/transactions/schedules/document cases/submissions/reviews/summaries/acknowledgements/history, instalment attempts/payments/allocations/receipts/recovery handles and invalidates pending work.

## Demo limitations and review

This is one browser's localStorage, not real authentication, cross-device coordination, production-safe multi-tab locking or a backend. Browser Web Locks are best effort. No real payments, identity, bank, government, messaging, calendar or advertising calls occur. No email/SMS/WhatsApp/social messages are sent. Source River Oaks inventory is a dated client-supplied snapshot, not a live inventory feed; graphical boundaries/facing remain approximate. Protected accepted purchase figures never follow later catalogue/offer changes.

See [WALKTHROUGH-D08.md](WALKTHROUGH-D08.md), [ACCEPTANCE-D08.md](ACCEPTANCE-D08.md), [TECHNICAL-D08.md](TECHNICAL-D08.md) and [verification/d08-check.txt](verification/d08-check.txt). **311 tests**, lint, TypeScript and build passed. D08 browser evidence is recorded in [verification/d08-browser-check.md](verification/d08-browser-check.md). The inherited bundle-size advisory remains (about 703 kB minified JS). Actual printer/PDF output, a separately configured foreign-timezone browser and exhaustive assistive-technology checks were not rerun. That D08 checkpoint included no legal validation, bank-endorsed requirements, live integration, deployment or D09 work; current D09 progress is documented separately above. HDFC/IDBI are named demo routes only.

## Land Power Phase 2 — local review

River Oaks is available at `http://localhost:5183/#projects/river-oaks-phase-ii`, with the persistent gallery immediately below its mapped layout. Customer sign-in/booking uses `/portal?entry=customer`; assigned marketing staff use `/portal?entry=employee`.

Run `npm run db:migrate`, then `npm run gallery:seed -- "D:\Radiant Terra\Land_Power_Phase2_reference\land-power-phase2-reference"` when initializing this existing local database. The generated marketing password is in ignored `server-data/local-marketing-login.txt`; routine seed reruns retain edits, archives and credentials. Do not regenerate existing environment configuration.

Use `Start-Radiant-Terra.cmd` for normal local startup. The installed Windows Startup shortcut runs the same launcher after sign-in. It starts Vite, Docker/PostgreSQL and the API; records and gallery bytes persist in the existing database volume.

Phase 2 validation: 624 application tests and 24 database/API tests passed, plus lint, TypeScript, production build and a zero-vulnerability dependency audit. Browser file selection for a new upload could not be verified because the automation picker failed; employee HTTP upload/publish and fresh anonymous access after service restart passed.

Important boundary: new authenticated River Oaks customer transactions use server-owned simulated state. The existing browser-local department workspaces and historical browser records remain separate. A server-authorized department adapter is still needed for staff review/reply/registration actions on those new server records. No live payment, bank, notification or identity-verification connection was introduced.

See [the Phase 2 implementation report](verification/phase2/IMPLEMENTATION.md) for changed files, routes, storage/seed/access checks, screenshots and precise remaining dependencies. No deployment, commit or push was performed.
# Website enhancement 01 — persistent site-visit requests (8 December 2026)

The public **Book a Site Visit** and **Plan your site visit** buttons now open one guest-capable form. It uses the existing Land Power logo and plotted-development photograph, an ivory/gold desktop preview/form layout, and a scrolling single-column mobile layout. No account, OTP, payment, appointment or plot hold is created by submitting it. Signup, provider configuration and UAT deployment are outside this increment.

## Local startup and verification

Use the existing project and `.env.server`; do not run setup/reset again over saved configuration. Node 24.12+ and the existing dependencies are required. If dependencies are already installed, do not run `npm ci` while a Vite process is holding its native binding.

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run server:start
```

In a second terminal:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run dev
```

Open `http://127.0.0.1:5183/`. The API listens on 5283; use the configured application origin so the existing cookie/origin controls apply. If a port is already running this project, reuse it; after server-code changes restart that project's API process. Verification commands:

```powershell
npm.cmd run check
npm.cmd run test:server
node --env-file=.env.server --test server/tests/site-visits.test.ts
```

`test:server` requires the configured local PostgreSQL instance. It creates uniquely named isolated databases and drops them afterward. It does not submit leads to UAT or send external messages.

## Canonical record and service boundaries

- `GET /api/site-visits/options`: current minimal venture choices and current IST calendar date. Opening the form creates nothing.
- `POST /api/site-visits`: guest-capable JSON submission. `server/site-visits.ts` appends an `Enquiry` to the existing canonical `state.sales.enquiries` in PostgreSQL `rt_demo_journey`. Existing `ENQ-…` references and Sales status conventions are retained. A guest has `customerId: null`; **Help me choose** has `ventureId: null`. Neither invents a profile/venture nor matches ownership by phone/email. A customer association is obtained only from the current authenticated server session.
- Migration **4**, `server/site-visits.sql`, adds `rt_site_visit_requests` for durable submission identity/fingerprint/receipt evidence. Canonical enquiry and receipt are written in the same PostgreSQL transaction under the existing shared advisory lock. No existing table is replaced and migrations 1–3 are unchanged.
- References, time, `New` status and `Unassigned Sales` queue are server-controlled. The receipt contains only the actual reference. No endpoint lists public enquiry records.
- `GET /api/sales/enquiries` and `POST /api/sales/enquiries/change`: authenticated Sales/admin only; explicit enquiry/visit/quotation-summary projections rather than a raw department dataset. Mutations reuse `WorkspaceService` and `applySales`, with the existing revision, CSRF, actor and operation checks. Marketing/customers/anonymous callers do not gain Sales access.
- Employee Sales sign-in now opens the persistent Enquiries inbox. Admin's existing Sales workspace reads the same canonical records. The browser-only **Sales Team (Demo)** screen links to employee sign-in; prepared profiles are not authentication and never receive real guest details. Shared `EnquiryListRow`, `EnquiryContact` and `SiteVisitRequestDetails` keep list/detail presentation consistent.

## Form, context and retries

Name (80 characters), complete international mobile (8–15 digits including country code), and venture/general selection are required. The editable calling code defaults to +91. Optional email uses the existing 120-character Sales contact limit; optional remarks permit 1,000 plain-text characters. A preferred date is a calendar date evaluated against Asia/Kolkata, the existing venture business timezone. Time is Any time, Morning or Afternoon. Preferences never become scheduled visits automatically.

Optional country/state each allow 80 characters. No approximate-location provider is configured for this form, so estimates are explicitly unavailable and manual entry remains usable. No GPS permission or new external lookup is requested. A future configured coarse-location adapter can provide country/state with truthful provenance; the existing customer city search must not be treated as a verified location estimate.

The form sends best-effort device category, browser/OS family, a random first-party session reference and an allowlisted relative route with query content removed. These are untrusted context, not identity or analytics. No hardware identifiers, precise coordinates or full browser fingerprint are collected. Only a valid explicitly supplied campaign relationship is captured; ordinary page visits do not invent campaign attribution.

The submit action creates one operation ID and disables duplicate clicks. Unknown/lost-response retries retain the original material request and key. PostgreSQL enforces one receipt; changed-content key reuse conflicts. Known validation errors preserve editable input. Actual save failure returns no success receipt and rolls back both records. Unconfirmed input is held in the open form (not persisted as personal data in browser storage); recover there before closing/reloading. Closing an unconfirmed form warns the visitor. No email/SMS/WhatsApp is sent automatically.

Sales sees source **Website Site Visit**, preferred date/time, requirements, queue and expandable **Request context**. Notes and follow-up retain their existing permissions. Guest/general records cannot be used to bypass the linked-customer/specific-venture prerequisites of quotations, scheduled demo visits or bank coordination. Management may count valid guest requests as enquiries, with a general request scoped only to All ventures, without exposing their private request context or increasing purchase/financial counts.

## Review evidence and limits

See `verification/site-visit/REPORT.md`, screenshots and `checkpoint.json`. Final verification: **633 application tests, 51 server tests, lint and build passed**. Four new domain tests and ten new database tests cover source sanitization, nullable integrity, reporting/privacy boundaries, persistence/restart, Sales access, retries/races, ownership, validation and actual rollback. The existing build still warns about a large shared demo chunk. An old homepage audit script needed only declarations for its Node globals to satisfy lint; no audit behaviour changed.

Migration 4 was applied twice locally: existing business/authentication/gallery/journey table contents remained unchanged, only the migration ledger advanced, and the second migration was a no-op. Browser tests used a separate disposable database on port 5286; their two enquiries and test account were removed afterward. No UAT deployment occurred. The existing demo booking/payment behaviour remains simulated; this form's enquiry persistence is real local PostgreSQL storage. Operational follow-up is manual. SMTP/SMS delivery, a campaign popup and further enhancements are not included.

## Website enhancement 02 — active-campaign homepage popup

The public homepage now reads `GET /api/campaign-promotion`. `CampaignPromotionService` selects from the **same PostgreSQL `rt_demo_journey.state.catalog.marketing.campaigns`** used by the authenticated administrator's existing Marketing workspace. It uses D03's campaign resolver, current Inventory status/allocation protection and price validation. No campaign was renamed, activated or rewritten in the real local database or UAT for this enhancement.

Only Active campaigns with a valid public venture overview, valid targets and at least one Available/unallocated qualifying target can display. The existing public overview currently maps `grove` to `#projects/river-oaks-phase-ii`; the fictional Meadows simulation has no public overview/approved project photograph and is not advertised. Original River Oaks imagery is used. Neither the supplied screenshot nor a different venture supplies assets or commercial facts.

The optional `presentation` object adds eyebrow (60 characters), headline (120), public details (1,000) and integer priority (0–999). Existing Customer message is the supporting copy. Missing creative fields fall back to the campaign's own title/message; priority defaults to zero. Selection sorts higher priority first, then stable campaign ID ascending. Configure these under **Employee Login → existing administrator → Marketing → campaign → Homepage popup presentation**. Pause an Active campaign before editing, Save changes, inspect Preview homepage popup, then explicitly Resume. The existing browser-only Marketing Team (Demo) editor also supports the fields, but its local simulation is separate from the server database. Existing real Marketing accounts remain gallery-scoped; this increment grants no new account permissions.

Current D03 campaigns are **percentage discounts in integer basis points on the plot base amount only**, with selected targets. They do not support fixed-amount discounts or scheduled validity dates. This increment does not invent those fields or change pricing semantics. Unknown imported schedule/fixed-amount evidence is ineligible rather than silently interpreted as a current percentage offer. Undated Active campaigns follow lifecycle/target availability, with no fabricated deadline. Calendar dates entered in the shared site-visit form remain IST preferences, not campaign deadlines or confirmed appointments.

`CampaignPromotion` opens only on the configured base homepage or `#home`, after a fresh server response and without another dialog/user interaction. One decision per tab is kept in guarded sessionStorage; a memory fallback prevents loops if storage is blocked. Starting another interaction or opening the visit form before the campaign response arrives records a skipped decision for that tab, so delayed data cannot interrupt the visitor after the form closes. With storage unavailable, a full document reload cannot preserve memory-only dismissal. Route changes, Escape, Close and the two CTAs do not reveal a second promotion. The modal traps keyboard focus, restores focus, locks/cleans up scrolling and keeps Close accessible on mobile. Staff preview actions are inert and do not affect visitor dismissal.

Eligibility is rechecked on fresh entry, focus/visibility/online resume, authenticated Marketing/Inventory change notification and before popup actions. A paused/unavailable offer loses its promotional content and offers ordinary browsing/site-visit continuation where the venture remains valid. There is no polling/streaming system. The public DTO omits target IDs, staff, customers and internal records. The offer-details disclosure shows actual copy, calculation basis and scope. All copy renders as text.

The popup closes before opening Prompt 1's **same `SiteVisitDialog`**. It passes verified venture/campaign context; only submitting creates an enquiry. `SiteVisitService` revalidates the campaign inside the existing locked transaction, saves its ID/revision/title as immutable acquisition evidence and returns the receipt only. A later invalid offer retains form input and provides **Continue without the offer**. Exact successful retries still return the original receipt after campaign pause. Explore uses the verified internal route; its in-memory origin may accompany a later visit in that page, never a supplied query-string redirect or price entitlement.

No SQL migration or package change is required: the existing JSON model gains optional validated presentation fields; absent fields remain absent on reads, and stored fields survive reload. Normal setup remains:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run server:start
```

In a second terminal in that same directory: `npm.cmd run dev`. Preview: `http://127.0.0.1:5183/`. Verification: `npm.cmd run check` and `npm.cmd run test:server` (the latter creates/drops isolated databases, requiring the established migration connection). Focused checks: `node --test tests/campaign-promotion.test.ts` and `node --env-file=.env.server --test server/tests/site-visits.test.ts`.

See `verification/campaign-popup/REPORT.md` for results, changed files, walkthrough, screenshots and known limits. Enhancement 02 stops here; no UAT deployment or next enhancement was performed.

## Website enhancement 03 — synchronized venture and plot browsing

The public River Oaks overview and default `#explore` now reuse `SharedPlotBrowser`, the existing `RiverOaksMap`, and a single public `BrowseSnapshot` from `GET /api/ventures/:ventureId`. `server/public-plots.ts` projects the existing PostgreSQL journey catalogue through the established status/allocation, campaign eligibility and integer-paise pricing functions. Its explicit DTO excludes imported owner names, private source documents and accepted customer financial terms. No new inventory store, package or SQL migration is introduced.

Both pages share filters, search, sort, Layout/List results, selection and prices. The original layout image, polygons, road/park coordinates and plot IDs remain unchanged. Selection uses a gold outline while retaining its status fill. The approved ivory/gold theme and original logo are retained; Explore replaces the generic illustration with a compact existing venture photograph. On mobile, details follow the map and the existing expanded/zoomable plan remains available.

Route example: `/#explore?venture=grove&plot=RO-012&view=list&status=Available&facing=South`. The public equivalent is `/#projects/river-oaks-phase-ii?venture=grove&plot=RO-012&view=list&status=Available&facing=South&section=plots`. Additional supported fields are exact numeric `area`, `price=under|mid|over`, `q`, `sort=number|price-asc|area-asc`, and a validated `campaign` origin. Route and sign-in returns are allowlisted; servers independently validate plot/venture/campaign relationships and current availability. Navigation/login never auto-submits an enquiry or booking. Ordinary refresh, focus/visibility/online resume and existing inventory/campaign notifications obtain new data; pending refresh disables booking and old venture responses cannot overwrite the current selection.

River Oaks has **143 mapped parcels and 141 source records**. RO-142/RO-143 retain their geometry with unverified/restricted status, no public price and no plot-specific action. Whole-venture statuses, actual bookability, matching results and offer-eligible available counts are separately labelled. Never replace these with screenshot totals. Display area uses `en-IN` whole-number rounding only; filtering/pricing retain exact source values. Identical rounded area labels include plot-number hints. Allocated plots do not expose private accepted prices.

Enhancement 01's shared site-visit form/backend now accepts an optional stable `plotId` with an exact parent check, immutable enquiry context and existing idempotency/Sales visibility. General plot enquiries remain separate. Enhancement 02 supplies live campaign summaries and plot-specific discount eligibility; merely seeing a campaign does not assign acquisition evidence. Carried campaign origin now also survives the validated URL context. No popup opens on venture/Explore routes.

The **Saved demo & controls** link opens `#explore?mode=local`, preserving the earlier browser-only profiles, saved journeys and failure controls. This is an explicit separate simulation mode; its records are not silently imported into the server catalogue. Existing fictional Meadows booking remains in that mode, while River Oaks uses its normal authenticated server booking review. Public/customer browsing uses no private profile cache and grants no additional staff access.

Startup remains `npm.cmd run db:start`, `npm.cmd run server:start`, and, in another terminal, `npm.cmd run dev` from this folder; preview is `http://127.0.0.1:5183/`. No Enhancement 03 migration is required. Run `npm.cmd run check` and `npm.cmd run test:server`; focused checks: `node --test tests/plot-browse.test.ts`. The server tests use isolated databases. See [Enhancement 03 report](verification/venture-sync/REPORT.md) for the source map, context contract, actual results, preserved-data checksums, screenshot evidence, exact review commands and limitations. No UAT deployment or Enhancement 04–06 work was performed.
# I2-02 — Public content and compact venture presentation

The River Oaks public introduction is compact, with its duplicate hero photograph removed. The original popup photograph and gallery component remain. The campaign popup and single venture offer band share `src/domain/publicOffer.ts` terms and use the established campaign resolver; they do not calculate a new discount. Styling is scoped in `src/public-venture.css`. Equivalent homepage, Projects, popup and direct links use `VenturePage` and `SharedPlotBrowser`.

**Current source limitation:** `server/public-plots.ts` still returns `simulation: true`, and `campaignPromotion.ts` marks normal promotions `simulated: true`. Public pages therefore show unavailable/contact guidance rather than advertise sample percentages, prices or a real reservation. Price filtering/sorting is unavailable for this source; an existing price-filter URL is explicitly explained and can be cleared. The separately identified exploration simulation retains its authenticated simulation entry. No commercial source, payment integration, status, accepted price or booking rule was replaced.

Campaign ownership remains D03 (`campaignsIn`, `eligiblePromotion`, `offerForPlot`, `priceFor`); inventory ownership and allocation checks remain D02/current source services. `campaignAvailability` is a read-only public status projection for old links and exhausted targets. Only actual Ended status produces an ended message; unsupported date evidence is unavailable, not an invented deadline. A campaign URL is attribution, never eligibility. Both current inventory and promotion provenance must support a genuine offer before its benefit appears in the band.

The optional phase location is omitted because it has not been established. `publicVentureLocation` currently returns null; the corporate Visakhapatnam header is not phase-location evidence. I2-03 owns future verification. Gallery management remains I2-04. Existing header language preference/translations are preserved; new body copy is English pending I2-07.

No reset, database migration, source reseeding or deployment is required. Use the existing PostgreSQL review environment:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run check
npm.cmd run access:review
```

Reuse the running port-5184 process rather than starting a duplicate. See [I2-02 report](verification/i2-02/REPORT.md) for all 12 acceptance checks, actual screenshots, exact working-tree checkpoint and known limitations. The existing review database has a Sales validation problem that blocks site-visit options. It was retained unchanged; isolated read-only fixtures verified presentation and context without submitting customer requests.

## I2-07 — English, Telugu, Hindi and Odia public journey

The existing header/mobile language control now translates the public shell, homepage/editorial/services/policies, venture/plot browsing, offers, gallery/lightbox, location/documents, site-visit/enquiry forms and all ten guided-assistant FAQs. Supported IDs remain `en`, `te`, `hi`, `or`. Native copy is grouped in `src/locales/`; `publicLocale.ts` supplies whole-message interpolation, English fallback metadata and explicit locale formatting. Existing header/request/chat/map dictionaries share the same preference. No external translator receives customer data.

Preference precedence is current explicit selection, then a valid saved `land-power.header-locale`, then English. Startup reads it synchronously; blocked storage still permits session switching. No language URL, new provider or profile preference service was added. Business IDs, currency, units, rounding, India visit timezone and canonical date values remain unchanged. Native script CSS permits natural wrapping and uses available Telugu/Devanagari/Odia font families. Public document language follows the choice; all four layouts remain LTR.

Language changes retain route/query context, selection/filter/list state, open gallery/chat/dialog, customer-written text, pickup/date preferences and validation. A pending or uncertain request keeps its original payload, submitted language and idempotency key. Retry recovers the same request even when progress/errors are displayed in a different language. Authorised Sales sees the recorded language and original Unicode text. Shared geolocation generations and customer-session isolation still govern callbacks.

**Translation maintenance:** Marketing → Venture photographs → Edit details → Public translations; and Marketing → campaign editor → Homepage popup presentation → Public translations. Enter the native fields, mark them checked against the current English source, then use the existing Save. This is source attestation within the normal editor, not a second approval workflow. Changes to source text/offer terms flag native text as needing update. Public readers withhold stale translations and use current English (`lang=en` where applicable), never an older claim. The same gallery/campaign IDs and ten-photo capacity apply in every language. Current baseline content also has exact-source catalog translations; future editable content uses those existing Marketing paths. Fixed editorial/configuration text is maintained alongside its English catalog source.

**Additive migration:** schema migration 9 adds nullable gallery translations. Run `npm.cmd run db:migrate` before restarting the API. It preserves existing data and does not create native copies of inventories or rewrite documents. It has already been applied to the current local preview. The complete local startup remains:

```powershell
Set-Location -LiteralPath 'D:\Radiant Terra\radiant-terra-demo'
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run server:start
```

In a second terminal run `npm.cmd run dev`; open `http://127.0.0.1:5183/#home`. Reuse running services instead of starting duplicate listeners. Run `npm.cmd run check`, `npm.cmd run test:access` (existing isolated test configuration), and `node verification/i2-07-coverage.ts` for verification.

Actual results: **720 application tests and 135 server tests passed**, lint/typecheck/build passed, 752 catalog source rows with no audited missing entries, 22 existing database-table fingerprints preserved. Four-language desktop/mobile evidence and five fictional saved/recovered enquiries are documented in the [I2-07 report](verification/i2-07/REPORT.md), with exact gaps, test boundaries and [checkpoint](verification/i2-07/checkpoint.json). The server test harness now uses an ephemeral port to avoid collisions with a review server. A non-fatal internal Portal bundle-size advisory remains for I2-08.

Native-speaker/business approval has **not** occurred. Browser-controlled permission prompts/date pickers, external maps/pages and authentic document pixels retain their own language. Approved names, identifiers, original addresses and the exact **Developed by INOFICIA TECH PVT LTD** credit are preserved. Unrelated internal employee/customer workspaces remain outside this public-journey translation scope. No deployment was performed; I2-08 and I2-09 were not started.


## I2-09 public-launch verification

See [the evidence-based report](verification/i2-09/REPORT.md), [source/build checkpoint](verification/i2-09/checkpoint.json) and [screenshots](verification/i2-09/gallery-final.png). Local check: 727 application tests, 135 PostgreSQL tests, lint/typecheck/build passed. Six isolated browser requests reached Sales; Marketing upload/public readback and limits were checked. Existing business data and original assets were preserved.

New simulated booking/payment success is denied by the normal server and public UI; historical outcomes remain recoverable. Public choices exclude fictional seed ventures without deleting their internal history. Withheld contacts are absent rather than shown as placeholders. The final report supersedes earlier readiness statements for the combined public-launch scope: **NOT YET READY** pending authoritative inventory/offer and geography evidence, providers, native/language reviews and target-environment verification. No deployment was performed.


## B4-01 — Home page animation (14 December 2026)

The hero uses a fixed 10-second zoom in and 10-second zoom out. Employee Login → My workspace → Website settings → Appearance provides an Admin-only global On/Off setting. PostgreSQL migration 18 adds `rt_website_settings.home_hero_animation_enabled`, default On only on first migration. Existing false values persist. The public projection is `homeHeroAnimationEnabled` plus its revision; unknown/failed reads and reduced-motion preference render a static image. Saves enforce active Admin authorization, CSRF, revision conflicts and idempotent retry, followed by a canonical read. Existing cross-tab invalidation is reused without new polling. Run the existing `npm run db:migrate` before restarting the server in another checkout.

See [the B4-01 implementation and verification report](verification/b4-01/REPORT.md) for exact startup commands, 761 application tests, 267 server tests, timing evidence, screenshots, source preservation, and the pre-existing full-lint blocker. Local migration and API refresh are complete; UAT deployment is separate.

## B4-02 — Landing-page leadership (14 December 2026)

The landing leadership profile now uses the existing ivory/gold theme with the complete approved biography, quotation, four values and visible `rk@landpower.in` email. The original portrait is served locally from `public/assets/land-power/director-1536.webp` and copied into the production build; no external image fetch or fallback is involved. The CTA retains `#company/leadership`, and email uses `mailto:rk@landpower.in`. Existing customer feedback, leadership detail content and B4-01 controls are preserved. No database migration is required.

See [B4-02 implementation, screenshots and verification](verification/b4-02/REPORT.md), including the existing full-lint limitation. Local production preview: `http://127.0.0.1:5283/#home`; development preview: `http://127.0.0.1:5183/#home`. Live deployment is a separate step.

## B4-03 — Brand Ambassador preparation (14 December 2026)

The approved copy, component, translations and scoped ivory/gold styling are prepared. Landing-page integration is waiting for the actual original seated Mishti Chakraborty photograph; no matching original was found in the project assets or application gallery metadata. The supplied design mockup has not been substituted for that photograph. Existing leadership, testimonial and hero behavior remained unchanged by B4-03. See [B4-03 status and verification](verification/b4-03/REPORT.md) for the exact missing input and completed checks.

## B4-04 — Automatic customer reviews (14 December 2026)

One six-review section replaces the compact testimonial, with the approved full text, ivory/gold styling, 5000 ms rotation, manual deadline reset, wrapping arrows, six markers and the retained internal `#testimonials` link. English, Telugu, Hindi and Odia use the existing locale catalog. The first original portrait is served from `/assets/land-power/customer-702.webp`; the other five original portraits are missing and use neutral icons pending the actual files. Full photographic acceptance is therefore blocked. B4-03 remains unmounted for its separate missing photograph.

See [B4-04 report, screenshots, limitations and source checkpoint](verification/b4-04/REPORT.md). TypeScript, scoped lint, production build and 24 focused tests passed. Local production preview: `http://127.0.0.1:5283/#home`. No live deployment was performed.

## B4-05 — Complete leadership detail profile (14 December 2026)

The existing `#company/leadership` URL now opens the full approved profile with its own biography, tagline and quotation, separate from the B4-02 landing copy. It reuses `/assets/land-power/director-1536.webp`, retains the `#contact` connection action and adds the visible `mailto:rk@landpower.in` link. The company overview remains at `#company`, and the existing advisor and site-visit content remain available below the profile.

See [B4-05 verification, screenshots and checkpoint](verification/b4-05/REPORT.md). TypeScript, scoped lint, production build and 24 focused tests passed. Local preview: `http://127.0.0.1:5283/#company/leadership`. The mailto address is verified; external mail-client launching was blocked by browser policy. No live deployment was performed.
