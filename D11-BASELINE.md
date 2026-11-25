# D11 foundation baseline — 25 November 2026 IST

D11 Section 1 is authorised. The user confirmed that remaining sections are coming. This is foundation verification, not a completed D11 implementation or acceptance claim.

## Actual checks

| Check | Result |
| --- | --- |
| Existing checkpoint | D10-R01: all 390 manifest file hashes matched before work |
| Applicable instructions | No AGENTS.md found in the workspace/parent search |
| Required modules | D01–D10 implementations, services and tests present |
| `npm run check` | Passed: 498 tests, zero failed/skipped; ESLint, TypeScript and Vite build passed |
| Runtime | Node 24.18.0; npm 11.16.0 |
| Running application | HTTP 200 at http://127.0.0.1:5183/; browser verified existing My Purchase/D10 published version 2 and preserved superseded version 1 |
| Existing warning | Vite reports a non-fatal chunk above 500 kB; app bundle about 890.72 kB minified / 239.02 kB gzip |
| Missing prerequisites | None identified in this foundation pass |
| D11 checks | Unrun: reports, counts, periods, permissions, CSV and D11 UI await the remaining specification |

Full baseline output: [verification/d11-baseline-check.txt](verification/d11-baseline-check.txt). The browser inspection was read-only. No reset, business mutation or source implementation change was performed. The existing lockfile/dependencies/storage identity remain unchanged. No Git repository is present; D10-R01 is a file-hash checkpoint.

## Foundation map and reuse points

| Area | Existing source and evidence |
| --- | --- |
| D01 purchase identity | `booking.ts` commits the accepted customer/property/price, original payment/receipt, allocation and related setup. `documents.ts:confirmedDocumentBooking` checks unique booking, owner/property and successful booking-payment/receipt relationships. |
| D02 bookability/protection | `inventory.ts:statusFor` gives purchase links precedence over stored catalogue status and respects client-source/unverified/mortgage restrictions. `booking.ts` and `workspace.ts:protectedPlot` use it. Reports must distinguish catalogue labels from transaction evidence, including conflicts. |
| D03 offers | `offers.ts` resolves canonical campaigns/current price; accepted purchase offer snapshots stay separate from mutable campaigns. |
| D04 enquiries/conversion | `salesTypes.ts` stores immutable source attribution and `linkedPurchaseId`, `linkedAt`, `linkedQuotationId`. `sales.ts:convertEnquiry` writes conversion/link time and relationships. Conversion activity must use real evidence, not infer it from quotation/visit/current status alone. |
| D05 schedule/date/money | `paymentPlans.ts`, `financeStorage.ts` and accepted purchase schedules provide exact paise, immutable rows and IST date-only conventions. |
| D06 required documents | `documents.ts:documentCase/readiness` validate assignment and current exact submission/review versions. Missing assignment is distinct from corrupt evidence or Ready. |
| D07 finance | `collections.ts:collectionProjection(dataset, bookingId, evaluationTime)` supplies validated accepted/collected/outstanding/due amounts and evidence. Reuse this calculator; do not sum allocations as additional payments or coerce unavailable to zero. |
| D08 banks | `bankAccess.ts:sourceOwner/linkedPurchase/sourceAliases/relatedReferrals`, correlated event evidence and `registrationPurchaseContext.ts:validatedPurchaseBankStatuses` preserve independent banks and alias conflicts. Reported disbursement is informational, not collection. |
| D09 completion | `registrationReadiness.ts`, frozen evidence validators in `registrationCompletion.ts` and `handoverCompletion.ts`, and registration read projections separate historical completion from current follow-up. Some wrappers contain role checks; extract a pure core if needed without impersonating a role or widening earlier endpoints. |
| D10 support | `supportAccess.ts:validateSupportRequest` validates public lifecycle/resolution cycles/closure evidence. `supportReads.ts` constructs explicit safe projections; private notes, recovery and audits remain separate. |
| Persistence | `DemoStore` rereads the canonical saved dataset and persists before publishing updates. `readState` preserves compatible unknown fields and refuses unsupported data without deleting the original. |
| Async/session | `mockRuntime.ts` uses 850 ms latency with reset/profile epoch checks; `registrationView.ts` supplies ephemeral view cancellation including away/back. |

D11 should capture one dataset and evaluation instant for a report, then run pure projections against that same captured input. Existing financial validation is intentionally conservative about contradictory/orphan evidence; the remaining specification must define report issue handling and denominators. No per-card live fetches or alternate financial calculator have been introduced.

## Preserved identity and startup

Approved brand: **Land Power / Real Estate & Constructions**; tagline **Your next chapter starts here.** Original client/project context **Radiant / Radiant Terra**, internal **M_Inoficia_RL**, developer **Inoficia**, package **radiant-terra-demo**, storage **radiant-terra-demo:v1**.

Designed & developed by Inoficia.

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Use the existing http://127.0.0.1:5183/ origin to retain saved demo data. `npm run preview` uses 4183. Port 5173 remains reserved for the separate application. A fresh dependency installation uses `npm ci` and the existing lockfile.

No new backend, messaging, payment, bank, government or other live integration was contacted. D11 design/implementation awaits the supplied remaining sections; nothing beyond D11 is authorised by this increment.
