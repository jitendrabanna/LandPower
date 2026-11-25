# D07 foundation inspection — Land Power

24 November 2026 IST. Starting application checkpoint: **D06-R01**. This report records foundation verification, not D07 completion/readiness.

Client: Land Power (original client/project branding: Radiant / Radiant Terra). Developer: Inoficia. Internal project identifier: **M_Inoficia_RL**. Existing package: **radiant-terra-demo**. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Actual environment and results

- Existing project: `D:\Radiant Terra\radiant-terra-demo`. No applicable AGENTS.md was found in the workspace/project/parent search. No replacement scaffold, dependency installation or framework change was needed.
- Node **24.18.0**, npm **11.16.0** meet the existing requirements (Node >=24.12.0, npm >=10). React, TypeScript, Vite, lockfile and all existing commands are retained.
- Existing development server **http://localhost:5183/** returned HTTP **200**. Vite uses dedicated strict port 5183; preview uses 4183. Port 5173 and the separate Msol application were not changed.
- Initial `npm run check`: lint passed; **251/252 tests passed, one failed**. Build was not reached because the test command failed. Full original output is retained in `verification/d07-baseline-check.txt`.
- The failing marketing service-replay test generated its reviewed D05 schedule using the wall-clock date, but committed through a fixed service clock of 23 November 2026. On 24 November the first booking correctly returned changed-date terms, so the later role-round-trip replay was not a committed request and was cancelled. This was a test-fixture defect, not a production retry bypass.
- Small prerequisite repair in `tests/marketing.test.ts`: derive the reviewed plan from the same explicit service clock and assert that the initial booking actually succeeded before testing replay. No runtime implementation or accepted data was altered.
- Rerun `npm run check`: **252/252 tests passed**, zero failures/skips/cancellations; lint with zero warnings, TypeScript and production build passed. Output: `verification/d07-baseline-recheck.txt`.
- Build: 98 modules, HTML 0.85 kB, CSS 113.68 kB (23.76 gzip), main JavaScript 593.11 kB (162.71 gzip). The existing >500 kB Vite advisory remains; build succeeds.

## Located foundation and reuse points

**D01.** `domain/booking.ts` creates a confirmed purchase with immutable accepted customer/venture/plot/offer/price snapshots, successful booking-attempt evidence, payment and receipt references, timeline and allocation effects. `attempts.ts` fingerprints material request contents and protects replay. `mockBookingService.ts` captures context, delays, rereads shared state and commits coherently. Account and Receipt enforce the selected customer's purchase ownership; original receipt amounts come from the accepted booking snapshot.

**D02 and D03.** `workspace.ts`, inventory helpers and workspace services enforce Inventory permission, revisions, intended fields and allocation protection, including transaction-linked allocation despite a conflicting Available flag. `marketing.ts`, `offers.ts` and `quote.ts` provide the canonical active-offer resolver, explicit scope/conflicts, current quote identity and accepted purchase protection. No new price calculator is needed for collections.

**D04.** `sales.ts`, sales types/storage/services and Sales/My Enquiries/Quotation views separate customer-safe fields from private notes, preserve Shared/Superseded quotation snapshots and maintain explicit enquiry-to-confirmed-booking links. `validateBookingSales` and `convertEnquiry` enforce current relationships and coherent conversion. Direct booking remains independent of Sales activity.

**D05.** `financeTypes.ts`, `finance.ts` and `paymentPlans.ts` contain the existing Finance profile, versioned configuration/defaults, immutable accepted schedules and shared current-balance projection. `purchaseSchedule` derives purchase paid/outstanding values and row Unpaid/Partly paid/Paid plus Upcoming/Due today/Overdue from explicit successful payment/allocation evidence and the current IST business date. Zero-value rows are No amount due and excluded from next/current dues. Missing positive-balance schedules keep due amounts unknown.

Optional `paymentEvidence` already supports validated successful-payment and row-allocation records for read-only projection; D05/D06 create no instalment payments. `financeStorage.ts` checks booking/customer/row/payment relationships, duplicate IDs, safe integer amounts, overpayments and invalid booking-deposit allocation. D07 should extend this financial model/projection, rather than create competing totals.

**Money/date conventions.** Money is integer paise; pricing retains six-decimal square-yard area and BigInt intermediate half-up rounding. Accepted remaining-balance allocations use basis points and deterministic largest-remainder rounding, with saved row-order ties. D05 stores the confirmation timestamp, Asia/Kolkata business date, calendar-day offsets and accepted date-only due dates. Collection activity must not regenerate those accepted amounts/dates or count the initial booking payment twice.

**D06.** `documents.ts`, `documentStorage.ts`, `mockDocumentService.ts` and Documents/Summary views contain unique payment-backed cases, frozen checklist assignments, exact-version samples/reviews, controlled public events, immutable published summaries and exact-version acknowledgements. Summary source is accepted booking/schedule data with historical balance at booking; later collection activity must not silently rewrite published content or document status.

**Shared state and navigation.** `DemoStore` retains `radiant-terra-demo:v1`, validates additive migrations and persists before exposing success. Services use the existing 850 ms runtime, reset generation, profile-switch epoch and commit-time rereads, with final synchronous validation/write and best-effort browser Web Locks. Customer and staff identities remain separate. Finance currently lands on Payment Plans; customer My Purchase already uses `purchaseSchedule` for its live outstanding balance. Independent payment/inventory/marketing/Sales/Finance/Documents scenarios and reset protection exist.

## Preserved state and pending specification

No application business data, storage key, role configuration, branding, accepted schedule, receipt or historical document was changed during this inspection. The only source edit is the deterministic regression-test repair. Reports/logs were added and the existing build was regenerated. The packaged D06-R01 archive remains unchanged.

The user confirmed that further D07 sections are coming. Instalment amount/selection rules, allocation semantics, collection receipts, Finance view permissions, failure controls and migration details will follow those sections. No speculative D07 collection mutation, screen, new payment record or receipt format has been added. The app stage remains D06 until D07 implementation is complete and verified.

No missing foundation module or material prerequisite blocker remains. Fresh browser interaction/printing was not exercised in this baseline pass; HTTP availability and the full automated suite were checked. Prior D06 browser evidence remains available. Physical/PDF output and a fresh foreign-timezone browser check remain unverified. No external payment SDK, live business service, deployment or D08 work was introduced.
