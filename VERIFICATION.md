# Verification record

## D12-R01 — 25 November 2026 IST

**D12 - Ready for review.** All 430 D11 checkpoint hashes matched at baseline; the existing 541 tests, lint, TypeScript and build passed before implementation. Final **572 tests passed (31 focused D12), zero failures/skips/cancellations; lint, TypeScript and production build passed**. The [44-check report](ACCEPTANCE-D12.md) records **43 Pass, 0 Fail, 0 Blocked, 1 Not run in full**: approved-image network-load failure was not fault-injected in the browser. Its fallback is implemented; literal rendering, manifest rejection and successful image loading were verified. [Full output](verification/d12-final-check.txt), [browser evidence](verification/d12-browser.md), [walkthrough](WALKTHROUGH-D12.md), [handoff](HANDOFF.md).

Marketing save/preview/publication, correction/discard, failed publication and fresh retry, protected access, scoped races, exact replay/recovery, truthful defaults/unavailability and source preservation pass. Desktop, 390 px layout, keyboard and normal D02/D03 live changes were exercised. Controlled fixtures cover reset and malformed data without resetting the saved review dataset. Actual concurrent browser-tab authoring, physical mobile devices, exhaustive assistive technology and native printing are unrun. The pre-existing bundle-size advisory remains (984.06 kB minified JS / 265.08 kB gzip). No further module is implemented. Older entries retain their historical checkpoint scope; the previous current handoff is archived as [HANDOFF-D11.md](HANDOFF-D11.md).

## D11-R01 — 25 November 2026 IST

**D11 - Ready for review.** D10 foundation baseline 498 tests and all 390 checkpoint hashes matched. Final **541 tests passed (43 focused D11), zero failures/skips, lint, TypeScript and production build passed**. The [44-check report](ACCEPTANCE-D11.md) records 43 Passed, 0 Failed/Blocked and 1 Not run in full: actual Dubai/UTC browser overrides unavailable; controlled Kolkata/Dubai/UTC boundaries pass. [Full output](verification/d11-final-check.txt), [numeric fixture](verification/d11-numeric-fixture.json), [browser evidence](verification/d11-browser.md), [walkthrough](WALKTHROUGH-D11.md), [handoff](HANDOFF.md). Native spreadsheet import/edit/save/reopen and OS printing are unrun. The existing large-bundle advisory remains. No further module has been implemented. Older entries below retain their original checkpoint scope.

## D09-R01 — 25 November 2026 IST

**D09 - Ready for review.** Original foundation baseline 311 tests; section-15 baseline 463; final **464 tests**, lint, TypeScript and production build passed. The [40-check report](ACCEPTANCE-D09.md) records 39 Passed, 0 Failed, one actual foreign-timezone browser condition Not run in full. Controlled timezone tests pass. Core registration, immutable handover/owner acknowledgement, current follow-up, failure/recovery, privacy and preservation are verified. [Final output](verification/d09-check.txt), [nine-step review](WALKTHROUGH-D09.md), [browser evidence](verification/d09-browser-section14.md), [final preview](verification/d09-browser-section15.md), [handoff](HANDOFF.md). Native print/PDF and complete interrupted-action browser recovery remain unrun; controlled service/storage/print-access checks pass. No known material core blocker remains. D10 has not begun. Older entries below describe only their original checkpoint.

## D07-R01 — 24 November 2026

**D07 - Ready for review.** All 280 tests, lint, TypeScript and production build passed. The initial D06 baseline had one date-sensitive fixture failure, repaired using its existing controlled service clock; baseline then passed 252/252. D07 adds 28 focused cases. Browser direct booking, coherent instalment success/failure/retry, receipt preservation, refresh recovery, Finance reads, ownership, mobile and keyboard checks passed. See [ACCEPTANCE-D07.md](ACCEPTANCE-D07.md), [verification/d07-check.txt](verification/d07-check.txt) and [verification/d07-browser-check.md](verification/d07-browser-check.md). Actual printer/PDF output and a foreign-timezone browser remain unrun; controlled IST tests pass. No D08 work is included. Older entries below describe their historical checkpoint scope.

## D03-R01 — 23 November 2026

**D03 - Ready for review.** Existing D02-R02 baseline passed 98 tests plus lint, TypeScript and build. Final D03 checks passed **130 distinct tests**, zero lint warnings, TypeScript and Vite production build (66 modules). Exact output: [verification/d03-check.txt](verification/d03-check.txt). The new Marketing Workspace, targeted 5%/7% offers, pause/resume/end, overlap rejection, failure/retry, accepted receipt preservation, role ownership, two-tab stale editor, mobile/keyboard and isolated QA reset were verified in the browser. Native Print/PDF output remains unverified. The user's localhost dataset was not reset; the running 5183 preview remains available. See [ACCEPTANCE-D03.md](ACCEPTANCE-D03.md) for the full 20-point matrix, actual examples, screenshots and unrun checks. D04 is not implemented.

## D02-R02 — 23 November 2026

River Oaks current catalogue rate is INR 6,500 per square yard. Mortgage bank-name and release-status entry is implemented within the plot drawer. **98 focused checks passed**, with lint, TypeScript and build; browser checks confirmed 143 rows at the new rate, release validation, saved bank information, enabled/disabled customer booking and mobile layout. Accepted old prices are covered by preservation tests. See [REVISION-D02-R02.md](REVISION-D02-R02.md).

## D02-R01 — 23 November 2026

The existing D01 baseline passed 69 tests, lint, TypeScript and build before changes. D02 final checks passed **91 tests**, zero lint warnings, TypeScript and Vite production build (57 modules). Workspace and customer browser flows, two-tab stale-editor handling, desktop/mobile, keyboard, persistence and reset were exercised. See [ACCEPTANCE-D02.md](ACCEPTANCE-D02.md) for the full 16-point matrix, exact observed examples, screenshots and explicitly unrun checks. Native printed/PDF receipt output remains unverified.

Designed & developed by Inoficia.

## Historical D01 user experience and connected-view verification — 22 November 2026

## Environment and dependencies

- Workspace and applicable project instructions inspected before changes; no applicable AGENTS.md found.
- Existing related project retained at D:\Radiant Terra\radiant-terra-demo.
- Node 24.18.0 and npm 11.16.0 verified against selected package engine and peer requirements before installing.
- React / React DOM 19.3.1, TypeScript 6.0.3, Vite 8.3.8 and compatible lint tools pinned exactly.
- package-lock.json records resolved versions and integrity hashes.
- npm ls --depth=0 completed without peer-dependency errors.
- No outstanding prerequisite blocker.

## Commands

| Command | Result |
| --- | --- |
| npm run dev | Vite started successfully on dedicated port 5183; browser journey verified |
| npm run build | Strict TypeScript check and Vite production bundle passed |
| npm run preview | Built application served on dedicated port 4183; application rendered successfully |
| npm run lint | ESLint and React Hooks checks passed with zero warnings |
| npm test | All 64 focused tests passed |

The latest production build contains 46 transformed modules and produces dist/index.html plus hashed JavaScript and CSS assets. No production deployment was performed.

## Focused automated tests

The suite covers sample inventory and dimensions; INR calculations and premium exclusion from the discount; successful booking references; one-shot payment failure and retry; unavailable plots and duplicate prevention; customer ownership and immutable snapshots; form validation; reset generation checks; storage round-trips and corruption; branding consistency; an actual pre-conversion v1 storage fixture; failed storage writes; aborting a delayed request; resetting during processing; rereading inventory through a second local store; and malformed/duplicate profile records.

The legacy fixture was produced by the original implementation before its files were removed. Its ownership, customer, plot dimensions, accepted rupee values and payment/receipt references survive normalization. Unmarked whole-rupee monetary fields are converted once to integer paise. Missing activity is backfilled once from saved timestamps and funding; existing malformed event arrays are rejected.

Additional tests cover Sold versus Booked, mortgage restrictions, combined inventory filters, stable saved event IDs/timestamps, and prevention of silently changed milestones after reload.

## React browser checks

- Development application loaded through Vite with the existing localhost storage namespace.
- Invalid email showed its inline error and focused the field.
- A forced simulated payment failure left the booking uncreated; retry succeeded.
- Bank-funded booking retained Demo Bank B and separate Pending / Not started milestones.
- Refresh retained the customer purchase, amounts, references, bank and timeline.
- Receipt view rendered the saved purchase and returned to My Purchase.
- Switching to Meera showed her empty account.
- A self-funded Meera booking showed Loan: Not requested.
- Mobile receipt at 390 px had no horizontal overflow (375 px client width, 375 px scroll width).
- Desktop components inspected at 1440 px.
- Reset Cancel returned to Demo Controls; confirming Reset restored original inventory.
- Production preview created a simulated booking, retained it across reload and reset successfully.
- No browser console warnings or errors were recorded during these checks.

Both tested origins were restored to initial sample data after verification. The temporary dev and preview servers were stopped after testing; start them using the README commands.

The Print action and A4 styles remain available. Native printed/PDF output was not inspected during this conversion, and no physical page was printed.

## Section 3 browser checks

- At 1440 px, Available tiles rendered white, Sold tiles yellow, and Mortgage tiles crossed. Held remained lavender and Booked blue-grey.
- Sold A-04 and Mortgage/Restricted A-07 both disabled Book Plot. The detail panel explained the restriction.
- List and Layout used matching statuses. Filtering Sold returned exactly A-04 and A-10 in the A-series demo inventory.
- Switching to Meadows changed the selected venture's campaign context and records.
- Empty My Account opened Explore with Available selected and 12 bookable A-series demo plots.
- Invalid email showed an inline error. While processing, the confirmation button was disabled.
- Forced payment failure created no booking or receipt and left A-12 available; retry succeeded with Demo Bank B retained.
- The saved timeline, including receipt reference, event times and Pending bank request, remained identical after reload.
- A second, self-funded purchase showed Loan: Not requested. The purchase selector switched between the two saved purchases.
- Switching to Meera hid Aarav's receipt and showed an empty account. Switching back restored Aarav's purchases.
- At 390 px, account, receipt and mortgage-filtered list had no horizontal overflow (375 px client and scroll width).
- The receipt displayed the saved matching references and exact developer credit.
- Browser console contained no warnings or errors during these checks.
- Reset restored initial sample data. Temporary viewport settings were restored after screenshots.

## Section 4 and real-venture clarification

The client confirmed River Oaks Phase-II is a running venture and explicitly chose to display it with simulated transactions. The app now distinguishes that real venture from fictional Radiant Meadows. River Oaks' supplied photograph opens in a layout viewer; interactive A-series records, dimensions, availability, prices and bookings are visibly simulated. No approval or investment-return claim was invented.

Automated checks additionally cover:

- Exactly two fresh prepared profiles with reserved .test contacts, two fictional banks, one campaign and one shared offer.
- Safe integer paise for all seeded prices, premiums, discounts, booking amounts and balances.
- A ₹50,000 booking cap, low-price bookings capped at accepted price, and zero-price handling without negative balances.
- Base-only discounts and half-up paise rounding around the half-paise boundary.
- Exact Indian-currency formatting including fractional rupees and maximum safe amounts.
- Rejection of fractional money inputs, negative values, overflow and mismatched storage units.
- One-time whole-rupee-to-paise compatibility and retention of any legacy third profile that owns saved purchases.

The latest production preview was checked through the browser:

- River Oaks labeled Real venture; Meadows labeled Fictional venture.
- Exactly Aarav Demo and Meera Demo in the fresh customer selector.
- Supplied photograph loaded at its original 899 × 1599 resolution; viewer opened and closed on desktop and mobile.
- Demo A-12 price remained ₹36,28,000 in the detail panel, booking form, account and receipt; booking was ₹50,000 and balance ₹35,78,000.
- Bank-assisted booking and reload retained the reference, venture and accepted amounts.
- Meadows B-12 loaded its different rate and ₹33,34,000 accepted price.
- At 390 px, receipt and booking/layout dialogs had no horizontal overflow.
- No browser warnings or errors observed. Test bookings reset and viewport restored after checks.

The production preview server was stopped after verification. Run the README commands to review locally.

## Section 5 and application port isolation

- Radiant Terra development uses 5183; build preview uses 4183. Both settings live in vite.config.ts and enforce strictPort.
- A second `npm run dev` while 5183 was occupied exited with the expected "Port 5183 is already in use" error; it did not move to another port or interrupt the running server.
- Both dedicated URLs loaded Radiant Terra through the browser. No Msol configuration, process, files or browser storage were changed.
- Read-only local listener inspection did not identify a currently listening process on 5173. It does not establish ownership or configuration of a separate UAT server. The user's Msol port assignment is preserved by keeping Radiant Terra off 5173.
- Port changes create new browser storage origins. Previous demo data at 5173/4173 is left untouched and is not automatically transferred to 5183/4183.

Additional automated checks verify immutable submission snapshots, current-customer changes while pending, switching away and back, a change saved by another tab before a storage event, cancellation followed by a different venture/customer booking, Pending loan linkage/contact validation, and prevention of booking callbacks from changing the active profile.

Browser checks on 5183:

- Changing the booking customer prefilled the selected customer's contact details.
- Choosing bank assistance prepared a Pending request for the displayed customer, plot and bank.
- During processing the customer selector was disabled.
- Closing Aarav's pending A-12 booking and immediately switching to Meera/B-12 cancelled the first attempt. Only Meera's B-12 purchase was created, using Demo Bank B.
- Reload preserved the saved purchase, timeline and Pending bank request.
- Aarav's My Account remained empty; A-12 remained Available. River Oaks kept 12 available plots while Meadows changed to 13.
- At 390 px the prepared-request booking panel had no horizontal overflow.
- Browser console contained no warnings or errors.

Test data was reset after verification, the temporary preview tab was closed, and temporary viewport overrides were restored. The owned development and preview servers were stopped; `npm run dev` starts the reviewed app on 5183.

## Section 6: simulated services and one saved dataset

`npm run check` passed: lint with zero warnings, all 50 tests, strict TypeScript and the Vite production build.

Additional focused tests verify:

- Saved catalog records, applicable campaigns/offers, prices and availability totals are used after reopening instead of being regenerated from seed modules.
- All application records share the single versioned namespace. Invalid catalog relationships, duplicate IDs and inconsistent dimensions are rejected.
- Dataset loading and payment simulation share an 850 ms delay. Read responses are isolated snapshots of current saved data.
- Reset cancels pending reads and bookings, including changes from a second local store before its storage event arrives.
- Two pending attempts consume a forced Failure only once; exactly one succeeds and creates a linked receipt.
- Reset clears corrected contacts, transactions, Pending loan requests, events and payment scenarios together and restores initial inventory.
- Browser-cleared storage creates one fresh persisted generation rather than repeatedly cancelling initial loading.
- Existing v1 saves normalize once and reopen without changing their serialized activity or references.

Browser verification on the dedicated 5183 origin:

- Initial loading displays Radiant Terra and Demo / Simulated.
- Failure disables processing controls, then leaves A-12 Available with no booking or receipt. Retrying the same bank-assisted form creates RT-D01-0001, the matching receipt, a Pending Demo Bank A request and its timeline.
- Reload preserves the purchase; Demo Controls shows Success after the one-use failure.
- Cancelling Reset Demo retains the saved booking and adjusted availability totals.
- A second tab confirmed Reset while the first displayed disabled Confirming controls. The pending form disappeared, both customer accounts remained empty after reload and initial availability returned. No old purchase reappeared.
- At 390 px, Demo Controls and Reset fit without horizontal overflow (375 px client/scroll width); the reset dialog remained inside the viewport.
- No browser console warnings or errors observed. Source inspection found no external service requests or remote assets; remaining http strings are SVG namespace identifiers. The former Google Fonts request was removed.

Test transactions were reset, the extra test tab was closed and temporary viewport overrides were restored. The owned development server was stopped after QA. Start the reviewed application with `npm run dev` on 5183; Msol's 5173 configuration remains untouched.

## Section 7: booking consistency

The complete check passes with 62 tests, zero lint warnings, strict TypeScript and a production build.

New tests verify:

- A successful booking commits its request outcome, payment, receipt, timeline and derived Booked availability in exactly one storage write. An identical replay writes nothing.
- Concurrent calls using the same ID return one result, including forced failure. Reopening the store preserves the result; replay does not consume a new payment scenario.
- Retrying an uncertain acknowledgement with the original ID cannot create a second transaction. A definite failure requires a new ID for a new payment attempt.
- Reusing an ID for different contacts, profile, plot or funding is rejected.
- Availability changes saved during the async delay are reread immediately before commit. Held, Booked, Sold and Restricted examples reject new bookings; another prepared customer cannot buy an already reserved plot.
- Accepted purchase, offer, price, venture, plot and contact snapshots remain unchanged after later catalog and profile edits and reopening. Inconsistent or missing accepted terms are rejected.
- Invalid attempt linkage, duplicate IDs, missing success records and corrupted request details are rejected.
- Older saves acquire deterministic request IDs once without modifying accepted values or creating transactions. Reset removes attempts and invalidates old retries.

Browser checks on 5183 confirmed a double-clicked failed simulation stayed in the booking form with A-12 Available. Double-clicking the explicit retry created exactly one visible purchase (RT-D01-0001). Reload preserved its ₹36,28,000 accepted price, ₹50,000 booking amount, receipt, Pending bank request and timeline. Meera's account remained empty and A-12 could not be booked by Meera; seeded Held plots also disabled Book Plot. No console warnings or errors were observed. Disposable test records were reset after screenshots, and the owned QA server was stopped.

## Section 8: responsive user experience

`npm run check` passed with 64 tests, zero lint warnings, strict TypeScript and a production bundle (48 modules). Two additional focused tests verify that unknown storage/service exceptions do not expose raw payloads or private implementation details, while known recovery guidance remains available.

Browser checks on the dedicated 5183 origin confirmed:

- Desktop keyboard selection opened Book Plot; Tab moved through the customer selector and labelled contact fields. Escape dismissed the native modal and restored focus to Book Plot.
- Invalid email submission focused the input, marked it invalid and linked its error text. Correcting it cleared the inline error. Processing exposed a busy form, a live announcement and disabled controls.
- Forced payment failure focused the failure notice and retained the form for retry. Retry created the expected purchase.
- Returning from My Account preserved Meadows, List mode, plot B-11 and the selected area/facing/price filters. Switching ventures retained each venture's plot and filters independently.
- Two test purchases could be selected separately. Viewing the older purchase's receipt, reloading it and returning to My Purchase retained that purchase. Switching to Meera showed an empty account; switching back retained Aarav's selected purchase.
- The empty account action opened Available plots and cleared other filters. An intentionally empty filter combination displayed No matching plots; Clear filters restored results.
- At 390 px, List was the default after reload. Layout remained available with readable status text and its own horizontal scrolling; focusing the layout and pressing an arrow key scrolled it. Selecting a list plot focused and revealed its detail heading.
- Booking was visually inspected at 320 and 390 px. Contact labels, required fields, visible focus, the sticky confirmation action and the simulated amount/no-real-payment notice fitted within the drawer without horizontal overflow.
- The mobile header displayed navigation, profile selection and Demo Controls clearly. Desktop Explore had no horizontal overflow (1265 px client and scroll width).
- No browser console warnings or errors were recorded.

The two disposable QA purchases were cleared through Reset Demo, the empty account was verified, and the initial Explore view was restored. Temporary viewport settings were reset. The owned development server was stopped after QA; `npm run dev` starts the reviewed app on 5183. Msol's 5173 process/configuration was not changed.

These are focused functional, keyboard and visual checks, not a formal accessibility audit or screen-reader certification. Native printed/PDF output was not rechecked in this section.

## Section 9: acceptance verification

The production build was tested on 127.0.0.1:4183. All 64 focused tests, lint, strict TypeScript and build passed. Successful and failed booking journeys, duplicate confirmation, profile ownership, refresh persistence, mobile use, branding and reset during processing were exercised again. The complete 13-point results and evidence are recorded in [ACCEPTANCE.md](ACCEPTANCE.md).

The native Print action was attempted but blocked embedded-browser automation without exposing a usable print preview. On-screen receipt checks passed; printed/PDF output remains unverified. This limitation is not counted as a successful print test.

## Section 10: D01-R01 review handoff

The application remains the section 9 accepted build. The README was condensed into startup instructions, a four-minute walkthrough, prepared profiles, scenario controls and storage limits; the detailed implementation notes were preserved as TECHNICAL.md. HANDOFF.md records D01-R01, the completed scope, acceptance checklist, screenshots and stage boundary.

All 64 focused tests were rerun after the README change and passed, including the shared-brand/documentation check. Lint, TypeScript, build and browser acceptance results carry forward from section 9 because application source and dependency inputs are unchanged. Native print/PDF output remains explicitly unverified.

The portable D01-R01 archive includes source, lockfile, assets, tests, built output and documentation, with dependencies installed using npm ci after extraction. It excludes node_modules, caches and browser data. Archive entries are checked against the workspace files and a SHA-256 checksum accompanies the delivery.

Status: **D01 - Ready for review**. Further work waits for feedback; D02 requires explicit client approval.

## D01-R02: restored access and selectable River Oaks plan

The development server was restarted on 5183 and is left running for review. A startup launcher and keep-running guidance were added. Msol/MsolRAG on 5173 was not changed. Earlier statements in this history that QA servers were stopped describe their respective past checkpoints, not this handoff.

The photo-traced map now exposes 143 numbered parcel records with roads, parks, compass, photo comparison, zoom/pan, find, fit and expanded view. Existing A-series purchases are preserved separately. New tests validate the traced geometry/schema, original-save upgrade and mapped booking persistence. `npm run check` passed all 69 tests, lint with zero warnings, strict TypeScript and production build.

Browser checks passed map selection, zoomed selection, pan, original-photo alignment, 41-row Sold filtering, empty/invalid-search states, mortgage/sold booking restrictions, expanded-detail focus, and 390 px map/320 px booking use. A forced failure for Plot 12 retained the form and inventory; retry created one purchase and receipt. Amounts, separate milestones, Meera ownership isolation and Aarav refresh persistence were checked. The on-screen receipt passed; native Print/PDF remains unverified.

Isolated QA transactions at 127.0.0.1:5183 were reset. Existing localhost-origin purchases were preserved. No console warnings/errors were observed. Temporary viewport overrides and reference/QA tabs were cleaned up. Screenshots and the current check matrix are in [REVISION-D01-R02.md](REVISION-D01-R02.md). Browser testing used the development server; the production bundle was built but its browser journey was not repeated in R02.

The photo trace is approximate, not surveyed/GPS geometry. Facing is indicative, commercial dimensions/areas/prices remain demo inputs, and the small Plot 142 edge boundary needs original-plan confirmation. These limitations are shown in the application and review report. **D01 - Ready for review; D02 awaits explicit approval.**

## Persistence boundary (unchanged)

This is single-browser localStorage shared by prepared profiles at the same origin. It does not provide authentication, multi-device data sharing, cross-device locking or production-safe allocation. Web Locks are only a best-effort safeguard between participating local tabs; localStorage is not a transactional reservation database. Seeded Held plots have no timed expiry engine. See README for the complete storage limits and request-ID semantics.

Designed & developed by Inoficia.
