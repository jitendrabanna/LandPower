# D04 acceptance — Land Power

**D04 - Ready for review · D04-R01 · 23 November 2026 IST**

Client: Land Power (original client: Radiant). Developer: Inoficia. Internal project identifier: M_Inoficia_RL. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Actual checks

| Check | Result | Evidence |
|---|---|---|
| Pre-change foundation | PASS: 140 tests, lint, TypeScript and build | D04-BASELINE.md; verification/d04-baseline-check.txt |
| Final `npm run check` | PASS, exit 0: **177 tests**, 0 failed/skipped/cancelled; lint with zero warnings; TypeScript; Vite build | verification/d04-check.txt |
| Added focused coverage | PASS: 37 D04 tests; existing 140 regression tests retained | tests/sales.test.ts and existing tests/*.test.ts |
| Local application | PASS: customer preview on localhost:5183; isolated UI checks on 127.0.0.1:5183 | verification/d04-browser-check.md |
| Browser workflows | PASS: intake, private/public separation, visit, sharing, current-price linked booking, conversion, ownership, refresh, failure/retry and duplicate-message handling | Screenshots below; browser log |
| Mobile and keyboard | PASS: 390 × 844 customer/Sales views, no horizontal page overflow; Escape/Keep editing/Discard and focus return exercised | d04-mobile-enquiry.jpg; d04-mobile-sales.jpg; browser log |
| Quotation document | PASS: owned saved document and values; access/publication tests | d04-quotation.jpg; focused service tests |
| System printing | **BLOCKED verification**: Print action invokes browser printing, but the in-app browser stalls at its system print dialog. No paper/PDF output verified. Use a normal browser for print review. | Saved document verified; no claim of physical/PDF output |
| Foreign-timezone browser | **UNRUN**: no browser timezone emulation. Controlled tests pass in UTC, America/Los_Angeles and Asia/Tokyo, including explicit IST input/display and business date. | sales.test.ts |
| External services/deployment/D05 | **NOT RUN / OUT OF SCOPE** | No external business integration or D05 implementation |

Final build: 83 modules; dist/index.html 0.84 kB; CSS 101.05 kB; JS 481.48 kB. Node 24.18.0, npm 11.16.0. No new dependency/framework. No failing baseline prerequisite was found.

## Requested acceptance checklist

“Controlled” means tests through domain/service/persistence layers, with controlled clocks and concurrent sequences; it does not imply every race was manually reproduced in a browser.

| # | Requirement | Result and evidence |
|---|---|---|
| 1 | Independent direct booking, receipt, ownership, failure and truthful stages | PASS — existing regression tests; browser linked purchase retained Pending loan and Not started registration. |
| 2 | Inventory/Marketing, allocation, offers and independent failures | PASS — existing regressions; Marketing pause exercised in browser; sales failure leaves other scenarios independent. |
| 3 | D03 migration/refresh preserves data without invented leads | PASS — edited inventory/campaign/history and accepted purchase loaded twice; empty sales added; original amounts/references unchanged. |
| 4 | Prefilled customer/staff capture and immutable owner/context | PASS — Aarav customer and explicitly selected Meera staff capture in browser; contact correction/relationship tests. |
| 5 | Duplicate-safe intake and explicit additional messages | PASS — duplicate returned ENQ-0002, retained text, Open existing then Add message; controlled replay/changed-ID checks. |
| 6 | Separate enquiry/visit/quotation/conversion states | PASS — Shared remained In progress; only payment converted; visit stayed Planned. |
| 7 | Coherent Close/cancel/clear and narrow Reopen | PASS — controlled Planned cancellation, private reason, task history; Converted rejects close/reopen/manual progress. |
| 8 | One Planned visit, time validation, reschedule/complete/cancel, IST | PASS controlled and browser scheduling; completion tested with clock. Foreign browser emulation unrun as above. |
| 9 | Converted enquiry manages its existing Planned visit | PASS — controlled reschedule/complete/cancel; browser retained actions while new follow-up/visit/quote actions absent. |
| 10 | Canonical quotation price/offer/deposit | PASS — SUDA and paise calculations, base-only discount and capped deposit test; browser quote matched formula. |
| 11 | Sales actions never allocate/create payment | PASS — controlled aggregate before/after checks; only successful customer payment created purchase in browser. |
| 12 | Stale/unavailable quotation blocks sharing/generation | PASS — current quote/allocation recheck before scenario consumption; explicit refresh then Share. |
| 13 | Immutable Shared versions and private replacement Draft | PASS — replacement publication, concurrent parent/child checks and failed share retaining original. |
| 14 | Owner-only enquiry/visit/quotation/print access | PASS — direct-ID/parent/publication tests; Meera empty after Aarav purchase, switch back restores Aarav. |
| 15 | Safe projections exclude notes/private fields/drafts | PASS — explicit nested fields/injected-private-field tests; Inventory/Marketing/bootstrap read stripping; browser note absent. |
| 16 | Real source context separate from later price offer | PASS — attribution validation/immutability tests; ordinary buttons store null acquisition campaign. |
| 17 | Current-price booking; stale context consumes nothing | PASS — browser saved 2% quotation versus current 0% after pause; stale/closed/superseded rejection tests. |
| 18 | One coherent linked purchase/payment/receipt/conversion and replay | PASS — browser RT-D01-0001/ENQ-0001; controlled duplicate replay after later campaign/state changes. |
| 19 | Manual linkage and both-side exclusivity | PASS — owner/venture/fixed-plot/payment matching, explicit links, competing claims, accepted snapshots unchanged. |
| 20 | Failure/retry/duplicate leaves no partial result | PASS — browser failed note retained then one successful history entry; storage/lost-ack/share replay/no-op tests. |
| 21 | Revisions, role/profile/reset protect pending writes | PASS — delayed services, parent/child revisions, role away-and-back, pending linked booking/read/save reset and malformed data retention. |
| 22 | Mobile, keyboard, dirty/loading/empty/error/conflict and branding | PASS — browser mobile/keyboard/loading/empty/failure; controlled conflict/role errors. Land Power follows the explicit branding correction; My Account, Workspace, tagline, Demo badge and credit retained. |

## Browser evidence

- verification/d04-sales-workspace.jpg — enquiry list.
- verification/d04-sales-converted.jpg — converted Sales detail with Planned visit.
- verification/d04-my-enquiries.jpg — safe customer enquiry and shared quotation.
- verification/d04-quotation.jpg — saved quotation document.
- verification/d04-current-terms.jpg — historical quotation versus current booking terms.
- verification/d04-converted-enquiry.jpg — one converted enquiry, linked purchase, visit still Planned.
- verification/d04-mobile-enquiry.jpg and d04-mobile-sales.jpg — responsive views.

UI QA used the separate 127.0.0.1:5183 origin. Its disposable test records were reset through the app after screenshots; existing localhost:5183 data was not reset. Other applications/ports, including 5173, were not modified.

## Limits

Single-browser localStorage simulation; no production authentication, multi-device coordination or production-safe allocation. No external message, invitation or payment sent. River Oaks remains a client-supplied snapshot, not a live feed. Actual printer/PDF output and foreign-timezone browser emulation are explicitly unverified above. No core implementation blocker remains. D05 requires separate approval.
