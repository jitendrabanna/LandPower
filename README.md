# Radiant Terra — D13 + database booking extension

## Land Power public homepage — 2 December 2026

The root URL now presents the approved Land Power homepage. Current visible identity: **Land Power**, **Real Estate & Constructions**, headline **Real Estate Handled the Way It Always Should Be**, credit **Developed by INOFICIA TECH PVT LTD**. Client legal identity: **LAND POWER LLP**. Internal project `M_Inoficia_RL`, package `radiant-terra-demo` and storage key `radiant-terra-demo:v1` are unchanged. Historical descriptions below refer to the previous demonstration releases.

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

There are no default server passwords. Customers use **New customer** to register their own account, or **Activate account** with the code issued for a staff-created record. Aarav/Meera are separate demo profiles. Local login navigation from `localhost:5183/portal` redirects to the configured `127.0.0.1` origin; API origin checks remain enforced, and the demo homepage's browser storage is not moved.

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
