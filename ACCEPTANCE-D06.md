# D06 acceptance — D06-R01

23 November 2026 IST. Approved public brand: Land Power. Client: Land Power (original Radiant); developer: Inoficia; internal project: M_Inoficia_RL.

Designed & developed by Inoficia.

## Commands and baseline

Baseline `npm run check`: 216 tests passed, lint/TypeScript/build passed. Final `npm run check`: **252 tests passed, zero failures/skips/cancellations**, lint with zero warnings, TypeScript and production build passed. The 36 D06 tests extend the existing Node test setup. Logs: verification/d06-baseline-check.txt and verification/d06-check.txt.

Node 24.18.0/npm 11.16.0; dependencies and lockfile retained. Development server returns HTTP 200 on dedicated 5183. Build: 98 modules; HTML 0.85 kB; CSS 113.68 kB (23.76 gzip); main JS 593.11 kB (162.71 gzip). Vite's >500 kB chunk advisory does not fail the build.

## Acceptance evidence

“Controlled” means actual automated domain/mock-service tests using saved state and explicit clock/operation ordering. “Browser” means exercised through the running application, not inferred from source. No listed pass relies on a fabricated screenshot or transaction.

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Passed | All 216 D01–D05 regression tests; browser direct booking with no Sales/document prerequisite, receipt, accepted schedule and truthful separate loan/registration states. |
| 2 | Passed | Controlled assigned/unassigned successful booking, failed payment and seeded Booked-only cases; browser new booking receives checklist v2. |
| 3 | Passed | Booking replay retains exact case/snapshot; document Failure remains unconsumed during booking. |
| 4 | Passed | Draft/incomplete validation, publication, revision, retirement, competing publication and one-family constraints; browser revised/published v2. |
| 5 | Passed | Empty/all-optional/duplicate/unsupported rows rejected; unassigned progress is unavailable, malformed pointers cannot claim readiness. |
| 6 | Passed | Controlled existing v1 preservation/new v2 assignment and explicit unassigned assignment; browser new v2 case. |
| 7 | Passed | Expected family/version/case revisions block stale publication/assignment; no silent version substitution. |
| 8 | Passed | URL/path/unknown/category/bytes rejection; browser sample catalogue and prominent fictional preview. |
| 9 | Passed | Exact current submission review, required public correction, separate private note; browser correction and variant replacement. |
| 10 | Passed | Controlled and browser Required 2/2 Ready for demo with Optional Missing. |
| 11 | Passed | Controlled and browser replacement returns to In progress while old acceptance remains. |
| 12 | Passed | Stale/competing terminal reviews cannot accept replacement or create two decisions. |
| 13 | Passed | Direct-ID case/submission/summary/purchase reads, print-view ownership and publication checks; browser Meera denied Aarav's summary URL. |
| 14 | Passed | Same-customer cross-case references rejected; non-Documentation roles rejected, including successful-request replay authorisation. |
| 15 | Passed | Explicit public projections exclude private notes/audits/Drafts; injected extra acknowledgement field excluded. Browser private-note text absent. |
| 16 | Passed | Controlled current catalogue/offer/template changes do not alter generated accepted-data summary; browser saved accepted price/schedule. |
| 17 | Passed | Missing legacy schedule, genuine zero balance and malformed money/schedule fixtures tested separately; malformed source blocks generation. |
| 18 | Passed, print-output caveat | Published source/content immutable across later activity, replacements and configuration; browser saved summary view exercised. Physical/PDF output not run. |
| 19 | Passed | Browser and controlled v1 share/ack → v2 share; v1 keeps acknowledgement and v2 starts unacknowledged. |
| 20 | Passed | Failed replacement share leaves old Shared/current pointer; new stale acknowledgement of superseded version rejected. |
| 21 | Passed | Controlled acknowledgement-first and share-first ordering; no acknowledgement transfer. |
| 22 | Passed | Exact submission/review/share/ack retries preserve historical outcome; changed payload conflicts; no duplicate business records/events. |
| 23 | Passed | Individual controlled failure/retry tests for submission/review/share/ack; browser failed acknowledgement then successful retry; scenario independence. |
| 24 | Passed | Reads, preview and print endpoint calls preserve data/scenario; no-op/existing returns also unconsumed. |
| 25 | Passed | Delayed service read/write with profile away-and-back or reset cancels; browser profile switch clears owned summary content. |
| 26 | Passed | Two legacy fixtures: unconfigured older schedule and representative D05 inventory/campaign edits/history, enquiry/private note/visit/shared quote, accepted bank-assisted purchase/schedule and all scenario settings. Repeat loads identical; one real-time unassigned system-init shell, no invented activity. |
| 27 | Passed | Controlled document actions leave purchase/payment/schedule/loan/registration/allocation/Sales data unchanged; browser shows separate stages. |
| 28 | Passed for exercised checks | Browser desktop and 390×844 mobile, no horizontal overflow, keyboard focus return/outline, dirty Escape preserve, loading/error/read-only/empty/reset states, shared Land Power branding and Inoficia credit. |

## Browser evidence and limits

See verification/d06-browser-check.md and d06-*.jpg. Tests used a separate 127.0.0.1:5183 browser-storage origin; the user's localhost:5183 saved data was not reset. Confirmed reset was performed only on the QA origin, then temporary tabs were closed and viewport restored. Existing customer preview remains available.

Unrun: physical printer/PDF output; a new foreign-timezone browser session; exhaustive assistive-technology/device testing. The saved print route and access checks passed. Existing controlled IST date/time tests pass, and D06 renders accepted dates without recalculating them. Full D01–D05 browser walkthroughs were not repeated; all regression tests ran. No production/legal/security certification, external integration or load testing was claimed.

No material blocker remains. Development-only failures found during implementation were repaired before the final combined check; earlier development logs are not final results. D07 is not included.
