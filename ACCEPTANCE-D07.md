# D07-R01 acceptance evidence — Land Power

24 November 2026 IST. **M_Inoficia_RL** · client Land Power (original Radiant / Radiant Terra context) · developer Inoficia · package radiant-terra-demo. Real Estate & Constructions. Your next chapter starts here. Designed & developed by Inoficia.

## Actual commands

| Check | Result |
| --- | --- |
| Baseline `npm run check` | Lint passed; 251/252 tests passed, one pre-existing date-sensitive marketing fixture failed; build not reached. Original output retained. |
| Baseline after focused fixture repair | 252/252 tests, lint, TypeScript and build passed. See D07-BASELINE.md. |
| Final `npm run check` | **280/280 passed**, zero failed/skipped/cancelled; ESLint zero warnings; TypeScript and Vite build passed. See verification/d07-check.txt. |
| D07 focused tests | 28 cases in tests/collections.test.ts; existing 252 regression cases retained. |
| Build output | 103 modules; HTML 0.85 kB, CSS 116.22 kB (24.19 gzip), JS 625.61 kB (171.12 gzip). Existing >500 kB chunk advisory, not build failure. |
| Runnable preview | Existing Vite server http://localhost:5183/; isolated browser QA at http://127.0.0.1:5183/. |
| Browser console | No captured warning/error entries during the D07 interaction pass. |

## User acceptance mapping

“Controlled” means real domain/service sequences using the existing Node test setup and in-memory storage adapters/explicit clocks; it does not claim a live provider or production concurrency guarantee.

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Passed, regression scope | All D01–D06 tests run; browser direct booking, accepted plan, original receipt links and automatic D06 case remain available. Complete older browser walkthroughs were not repeated. |
| 2 | Passed | Browser Finance Payment Plans/Collections navigation and accepted purchase/receipt reads. |
| 3 | Passed | Accepted customer/property/row amounts automatically loaded; Finance read-only panel has no collection-write or Paid control. |
| 4 | Passed | Controlled earliest residual/order/partial case; browser full first row and later early row labelled Not yet due. |
| 5 | Passed | Read-only confirmation amount; invalid editable/partial/skipped-row/currency requests rejected; no automatic next-row payment. |
| 6 | Passed | Exact normal fixture through settlement; zero/tiny one-paise cases; booking counted once; preserved compatible partial evidence. |
| 7 | Passed | Atomic one-attempt/payment/allocation/receipt/public-event assertions; browser new receipt and exact totals after success. |
| 8 | Passed | Controlled and browser Failure creates only failed attempt; unchanged totals and no receipt. |
| 9 | Passed | Original row-1 outcome/receipt replay after all rows, plan retirement and later date; browser old receipt unchanged after settlement. |
| 10 | Passed | Known Failure replays without consuming scenario; browser Try again reviews current terms and creates one new success. |
| 11 | Passed | Same-ID concurrent services yield one evidence set; different identities cannot double collect. Commit-time stale loser never pays next row or consumes Failure. |
| 12 | Passed | Accepted financial key, relevant revision, exact row and residual checks reject changed terms before attempt. |
| 13 | Passed | Changed request payload, customer, row, amount and context conflict; duplicate identity produces one logical result. |
| 14 | Passed | Adapter writes then throws to simulate lost acknowledgement; reopened store recovers same saved receipt/ID. Browser receipt navigation and full refresh recover original successful result. |
| 15 | Passed | Precommit storage failure preserves records/scenario and handle; storage-unavailable reads remain uncertain and block fresh payment. No optimistic success. |
| 16 | Passed | All independent scenarios asserted; invalid/read/preview/print/replay paths consume none. Browser labels clearly separate booking and instalment. |
| 17 | Passed | Direct booking/schedule/row/attempt/payment/allocation/receipt/outcome parent checks; same-owner cross-booking rejection. |
| 18 | Passed | Customer B and other staff denied; Finance cannot mutate. Explicit projection excludes injected private fields/recovery/scenarios. Browser Meera denied Aarav receipt URL. |
| 19 | Passed | Delayed away/back epoch invalidates old callback; reauthorised original payload can resume. Stale reads cancelled; browser profile switch clears owned content. |
| 20 | Passed | Reset during delayed reads/payments clears handles, changes generation and prevents old request replay/recreation; existing full reset regressions pass. |
| 21 | Passed | D06 fixture with submission/review/private note/shared summary/acknowledgement remains unchanged after collections; all purchase/quote/Sales/Finance/catalogue fields and old receipt snapshot compared. |
| 22 | Passed | Genuine legacy missing schedule keeps known positive outstanding, unknown due amounts and no payment preview. |
| 23 | Passed | Missing/mismatched/orphan/duplicate/cross-booking/unsafe/overallocated financial evidence blocks payment and returns no confident total; original records unchanged. Original terminal replay also requires its durable receipt/allocation/event. |
| 24 | Passed | Retired source plan and unrelated catalogue/campaign/checklist edits do not invalidate accepted rows/residuals. |
| 25 | Passed | All other module states unchanged after collection; browser settled sale still has Loan Not requested, Registration Not started and Required accepted 0/2. |
| 26 | Passed | Representative D06 migration adds empty D07 state once, preserves booking/schedule/cases/reviews/published summary/ack and compatible extension fields; repeated loading identical. Compatible collections preserved; unsupported data bytes retained. |
| 27 | Passed, output caveat | Authorised receipt/print-view and outcome reads have no mutation/scenario effect; safe projections verified. Actual printer/PDF output was not run. |
| 28 | Passed for exercised checks | Desktop and 390×844 mobile; no page horizontal overflow; keyboard Enter/Escape with focus return; loading/empty/error/recovery/failure/settled states; saved Land Power branding and Inoficia credit. Exhaustive assistive-technology testing not claimed. |

## Controlled amounts and dates

Normal fixture: 1 Nov 2026 IST booking; accepted sale ₹10,00,000, deposit ₹50,000; rows ₹1,90,000 / ₹2,85,000 / ₹4,75,000 due 1 Dec / 31 Dec / 30 Jan. At 31 Dec: collected ₹50,000, outstanding ₹9,50,000; overdue ₹1,90,000, due today ₹2,85,000, currently due ₹4,75,000. After first success: ₹2,40,000 collected / ₹7,60,000 outstanding. After second: ₹5,25,000 / ₹4,75,000, currently due zero. Failed final attempt preserves totals; final success settles exactly ₹10,00,000.

At 2026-11-30T18:29:59Z a Dec1 row is Not yet due; at 18:30Z it is Due today; after Dec1 18:30Z it is Overdue. Same reviewed financial request remains valid across midnight. Existing D05 month/year/leap-day/overflow/largest-remainder tests also run. Tiny ₹0.01 residual collects once and skips the zero row. Zero sale balance and legacy unscheduled positive balance remain distinct.

## Browser evidence and limits

See verification/d07-browser-check.md and d07-*.jpg. UI QA used a separate 127.0.0.1 origin and did not reset the user's localhost saved data. One UI booking, two successful instalments and one failed attempt remain at that isolated QA origin. No collection seed was added. Temporary tabs were closed and viewport restored.

Unrun: actual printer/PDF output, a separate browser configured to a foreign timezone, exhaustive screen-reader/device checks and full repeated D01–D06 browser walkthroughs. Controlled services/ISO clocks and all regression tests ran. No real provider, bank, identity, messaging, deployment, security certification, reconciliation or load testing was attempted. Browser storage and simulated roles are not production financial guarantees.

No material blocker remains. Earlier development logs are not final verification results. Stop at D07; D08 requires explicit approval.
