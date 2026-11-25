# Radiant Terra — D02 acceptance results

**Historical D02-R01 verification below.** Current D02-R02 updates the River Oaks rate and adds mortgage bank entry; see [REVISION-D02-R02.md](REVISION-D02-R02.md) for its 98-test result and browser evidence. The amounts below describe the R01 tests actually performed, not current catalogue prices.

**D02 - Ready for review** · **D02-R01** · 23 November 2026  
Client: Radiant · Developer: Inoficia · Internal project identifier: M_Inoficia_RL  
Real Estate & Communities · Your next chapter starts here.

Designed & developed by Inoficia.

## Commands actually run

Baseline before D02: **npm run check passed** — 69 tests, lint with zero warnings, TypeScript and Vite build. No prerequisite blocker.

Final implementation: **npm run check passed** — **91 passed, 0 failed/skipped/cancelled**, lint with zero warnings, TypeScript and Vite production build (57 modules). Full output: [verification/d02-check.txt](verification/d02-check.txt). Node 24.18.0 / npm 11.16.0. No new dependency installation. Local dev server uses 5183; Msol's 5173 was not changed. Development HTTP 200 with D02 content was verified. The npm run preview command also started successfully on 4183 and returned HTTP 200 with the built asset references; that temporary preview was stopped after checking.

Browser verification used the existing in-app browser and a disposable **127.0.0.1:5183** origin, keeping the user's **localhost:5183** saves separate. All rows below distinguish browser observations from controlled tests.

## D02 acceptance matrix

| # | Requirement | Actual evidence / result |
| --- | --- | --- |
| 1 | D01 browse/book/receipt/ownership | **Passed:** browser self-funded Aarav booking and Meera bank-assisted failure/retry; My Purchase/receipt; profile separation. Existing D01 regression tests pass. |
| 2 | Existing transactions survive extension | **Passed, automated:** representative D01 completed purchase loaded twice; catalogue, IDs, prices, ownership, loan/events/accepted details unchanged, no duplicate/write on second load. Legacy fixture and reopening tests retained. |
| 3 | Staff entry and guards | **Passed:** browser one-step Inventory Team entry, separate customer identity, customer-mode Workspace access-required view; service permission/actor rejection tests. |
| 4 | Venture records, counts, search/filter | **Passed:** browser River Oaks and Meadows counts; search 12/11A, empty search recovery and Booked filter (two Meadows records). Shared record/count tests. |
| 5 | Venture updates preserve receipts | **Passed:** browser changed venture description, verified storefront update and exactly unchanged pre-existing receipt text. Snapshot preservation tests. |
| 6 | Individual plot edits propagate | **Passed:** browser premium ₹1,25,000.50 on plot 12, rename 11 to 11A, rate ₹19,000.01 and premium ₹26,000.25; map/detail/customer price update without refresh. Automated unrelated-plot equality and dimensions/area checks. |
| 7 | Validation and atomic rejection | **Passed:** browser missing status reason blocked with draft retained. Tests reject duplicate/empty numbers, unknown/immutable fields, independent area, invalid dimensions/facing/road/money and malformed envelopes; no partial write. |
| 8 | Exact D01 pricing | **Passed:** pricing tests retain base-only discount, half-up paise rounding, premium, deposit cap and overflow rejection. Browser price ₹37,50,002.21 = ₹38,00,002 − ₹76,000.04 + ₹26,000.25. |
| 9 | Reasoned status transitions | **Passed:** all six A/H/R transitions tested. Browser Restrict blocked booking; release with reason enabled it. Missing reason rejected. |
| 10 | Allocated protection | **Passed:** browser newly booked plot 12 and seeded B-10 read-only with no Save action. Tests cover Booked/Sold fixtures and purchase-linked allocation despite Available flag. |
| 11 | Stale editors/quotes | **Passed:** two browser tabs saved competing edits; old editor rejected, Reload latest showed new rate with old draft separately. Controlled tests cover booking completing after editor open, changed quote requiring new confirmation, no transaction/scenario consumption on refresh, and unavailable stale quotes. |
| 12 | Duplicate/failure/retry | **Passed:** browser workspace Failure preserved draft, no history, retry produced one group. Tests cover duplicate requests, reopened/lost-ack retries, unchanged saves and real storage failure without optimistic state. |
| 13 | Refresh/history/role ownership | **Passed:** browser renamed number, price and history persisted after refresh; staff/customer switches retained selected customer; Meera initially had no Aarav purchase. Migration and ownership persistence tests pass. |
| 14 | Pending role change/reset | **Passed, controlled:** staff role away/back, profile changes including unseen storage changes, pending customer role change, reset during staff read/save and customer booking all prevent stale commit. Browser ordinary reset restored original price/status and zero history. |
| 15 | Responsive/accessibility/states | **Passed for checked scope:** desktop and emulated 390/320 px; no drawer horizontal overflow; mobile save/price preview; keyboard Escape/Tab/Enter, focus return, dirty-close and dirty-hash-navigation Keep/Discard; loading, empty, validation, failure, conflict and read-only states observed. |
| 16 | Branding/navigation | **Passed:** shared brand configuration, Workspace title, customer My Account label, D02 badge/caption, receipt and exact Inoficia credit; documentation branding test passes. |

## Concrete browser walkthrough results

- Aarav plot 12: premium changed from ₹1,00,000 to ₹1,25,000.50; accepted amount **₹36,53,000.50**, paid ₹50,000, balance **₹36,03,000.50**. Self-funded, registration not started.
- Restrict/release each recorded a reason. Book Plot was disabled while Restricted.
- Venture description edit did not change the already-issued on-screen receipt.
- Workspace failure on plot 11 retained ₹25,000.25; retry saved one group. A later mobile number/premium edit produced one group containing both fields.
- A second editor changed plot 11A's rate. The stale editor failed, retained its old draft and displayed latest values after Reload latest.
- Meera's failed payment on 11A left it Available. Retry created **RT-D01-0002 / RCT-DEMO-0002**, amount **₹37,50,002.21**, Loan Pending with Demo Bank A, Registration Not started.
- Reset restored 83 Available / 41 Sold / 19 Restricted in River Oaks, original plot-12 price and zero history. This reset affected only the disposable QA origin.
- Inspected browser console: no warnings/errors in the final QA tab.

## Scope of verification and limitations

Controlled tests, rather than UI timing, verify stale customer quote refresh, repeated mutation/booking IDs, storage-write failures, migration and reset/role changes during pending operations. The stale staff conflict additionally ran in two browser tabs.

A native discard popup in the embedded test browser interrupted an early check. It was replaced by the in-app confirmation and browser control recovered; Keep editing, keyboard discard, focus return and navigation guard then passed.

**Unrun:** native printed/PDF receipt output and pagination (existing D01 embedded-browser limitation), physical mobile devices, exhaustive screen-reader/cross-browser audit, live UAT/deployment, production concurrency and external business integrations. On-screen receipt snapshots were verified. No real print/payment/bank/message action was performed.

The photograph trace remains approximate, and River Oaks dimensions/prices are demo inputs. Browser-only roles and history are not a security or auditing boundary.

## Screenshots

- [Workspace overview](verification/d02-workspace.jpg)
- [Booked plot read-only drawer](verification/d02-booked-readonly.jpg)
- [Mobile save and calculated price](verification/d02-mobile-editor.jpg)

D01 evidence remains in ACCEPTANCE.md, VERIFICATION.md and REVISION-D01-R02.md. No D03 implementation is included.

Designed & developed by Inoficia.
