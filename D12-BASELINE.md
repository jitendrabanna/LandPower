# D12 foundation baseline — 25 November 2026 IST

Section 1 is authorised. The user confirmed that the remaining D12 sections are coming. This records foundation verification and existing content ownership before changing public rendering. It is not a D12 implementation or acceptance claim.

## Actual checks

| Check | Result |
| --- | --- |
| Existing checkpoint | D11-R01: all 430 manifest file hashes matched before work; no changed/missing checkpoint files |
| Applicable instructions | No AGENTS.md found in the project or inspected parents |
| Foundation | D01–D11 source, typed services, persistence, domain projections and tests are present |
| `npm run check` | Passed: ESLint, all 541 tests, TypeScript and Vite production build; zero failed/skipped tests |
| Existing build warning | Non-fatal bundle warning above 500 kB: JavaScript 935.98 kB minified / 252.58 kB gzip |
| Browser | Existing app at http://127.0.0.1:5183/ loads public browsing, enquiry preview, Marketing campaigns and Management reports; no captured browser console errors during this check |
| Startup | Attempting a second dev server correctly failed because port 5183 was occupied. Reused the already running application; no process was stopped or other port repurposed |
| Prerequisite repairs | None required or performed in this pass |
| D12-specific checks | Unrun: editable fields, publishing, public projections, migration and acceptance await the remaining specification |

Full baseline output: [verification/d12-baseline-check.txt](verification/d12-baseline-check.txt). No source code, dependencies, lockfile or business data was edited. Browser navigation used the prepared profiles, opened but did not submit an enquiry, and restored Management mode. No Reset Demo, payment, campaign save, publication or other business action was performed. This baseline does not claim a fresh manual walkthrough of every earlier module.

## Public defaults and source ownership

| Surface | Actual location and owner |
| --- | --- |
| Entry / homepage | `src/hooks/useRoute.ts` defaults to `explore`; `src/App.tsx` renders `PlotBrowser`. There is no separate homepage/CMS route in D11. |
| Hero defaults | `src/components/PlotBrowser.tsx`: fixed tagline from `BRAND.tagline`, supplementary paragraph “Discover a place to belong. Explore the customer booking demo.”, and demo introduction/developer credit. Styles are in `src/styles.css`. |
| Fixed identity | `src/config/brand.ts`, `src/components/BrandLockup.tsx`, `Header.tsx`, `index.html`. Branding, descriptor, tagline, developer credit and demo disclaimer are shared presentation, not existing Marketing campaign fields. |
| Venture identity/master | Persisted `state.catalog.ventures`; initial values in `src/data/sampleData.ts`, `seedCatalog.ts` and source migrations. D02 `workspace.ts:applyStaffSave` owns permitted name/location/description edits with entity revisions. `PlotBrowser` currently reads these fields directly, including the optional master description. |
| Source layout / facts | `VentureReference.tsx`, `RiverOaksMap.tsx`, `PlotSourceDetails.tsx`, `riverOaksPlan.ts`, measurements and source migration. River Oaks plan/photo attribution, dimensions, approximate boundaries and verification notices remain source facts. |
| Plot availability | `domain/inventory.ts:statusFor/countsFor`, booking validation and allocation relationships. A saved purchase takes precedence over an Available catalogue label; source restrictions remain enforced. D12 copy must not become an availability source. |
| Campaign presentation | `catalog.marketing.campaigns`, `domain/marketing.ts:campaignCounts`, `domain/offers.ts:campaignsIn/campaignOffer/offerForPlot/currentPrice/pricedPlot`. Current active campaign cards and accepted/protected offers have their existing D03 ownership. |
| Price/reconfirmation | `domain/pricing.ts`, `domain/quote.ts:quoteFor`, `domain/booking.ts:confirmBooking`. The quote includes material plot/venture/offer terms, including the existing master description. Supplementary D12 presentation must not accidentally overwrite those master/commercial terms or add unrelated content to quote reconfirmation. |
| Enquiry entry | `PlotBrowser` venture/plot buttons call `App` → `EnquiryCapture`; existing campaign context is passed only where present. `EnquiryCapture` and Sales services handle customer identity, immutable source context, deduplication and attribution. Public content links should reuse actual entry points, not introduce another enquiry store. |
| Public FAQ default | No FAQ component or content collection found in the current source. New D12 FAQ fields/defaults await the supplied scope. |
| Public assets | `public/assets/river-oaks-phase-ii.png` (supplied plan), `land-power-logo.png` (supplied artwork), `landscape.svg` (existing illustrative landscape), `favicon.svg`. These existing assets have distinct purposes; their presence is not permission to turn the source plan into generic decorative content. |
| Fictional document fixtures | `src/data/documentSamples.ts`, `registrationSamples.ts`, `handoverSamples.ts`. Generic sample content is separate from protected submission/case/version metadata; D12 must not expose contextual documents or repurpose protected records as public content. |

## Existing module boundaries and reuse points

| Area | Existing implementation to preserve |
| --- | --- |
| D01 | `booking.ts`, `mockBookingService.ts`, accepted purchase/customer/property/price snapshots, original payment/receipt and request replay. Booking checks the material quote and commits coherently. |
| D02–D04 | `workspace.ts`, `inventory.ts`, `offers.ts`, `marketing.ts`, `sales.ts` and corresponding mock services. Existing venture ownership, offer protection, enquiry ownership/deduplication, shared quotations and explicit conversion links remain authoritative. |
| D05 | `paymentPlans.ts`, Finance configuration and immutable accepted schedules; exact paise/date rules and missing-schedule state. |
| D06 | `documents.ts`, assigned requirement snapshots, exact submission/review versions, published agreement content and version-specific acknowledgement. |
| D07 | `collections.ts:collectionProjection`, transactions/allocations/receipt evidence, terminal results and owner-scoped recovery. No new financial calculation belongs in D12. |
| D08 | Bank access/source-link validators, immutable authorised/submitted packets, public status projections and informational disbursement. |
| D09 | Registration readiness/completion, handover versions and acknowledgement, frozen evidence and current follow-up. |
| D10 | `supportAccess.ts:updateAccess` and `supportReads.ts` enforce confirmed-purchase/venture access to Published/Superseded project updates. These purchase-gated updates are not the D12 public content feed. Support conversations, notes and Drafts remain separate. |
| D11 | Management capture/report/export services use a single ephemeral reporting snapshot and explicit safe DTOs. Marketing receives no Management reporting permission through D12. |
| Persistence | `src/persistence/demoStorage.ts:DemoStore.update` reads latest canonical data, applies a callback, persists before publishing in-memory state and preserves compatible unknown fields. Storage remains `radiant-terra-demo:v1`. |
| Async cancellation | `mockRuntime.ts` uses 850 ms mock latency, abort signals, reset generation and profile epoch; `registrationView.ts:RegistrationViewGeneration` provides reusable ephemeral view invalidation, including away/back. |
| Mutation/recovery patterns | `mockSupportService.ts` and its domain mutation layer demonstrate exact operation replay, scoped recovery, view/profile cancellation and final synchronous commits, with optional browser Web Locks. Adapt narrowly when D12 lifecycle requirements arrive. |

## Browser observations

- Public Explore Plots displayed the existing tagline, supplementary introduction, fixed developer credit, two venture choices, live campaign copy and current availability counts.
- The existing saved River Oaks plot 12 remained Booked, showed its accepted/protected price, and had a disabled booking action. The baseline did not create another purchase.
- Opening Enquire about this venture prefilled Aarav's prepared identity and River Oaks context. The customer selector was disabled. Closing the untouched form created no enquiry.
- Selecting Marketing Team opened the existing Campaigns workspace and loaded both current campaigns. No content editor exists yet.
- Returning to Management loaded a fresh read-only snapshot showing one purchase, verified collected INR 10,34,251.30 and zero outstanding. Its existing registration/handover and current-follow-up indicators remained separate.

## Identity and startup

The approved repository identity remains **Land Power / Real Estate & Constructions**, tagline **Your next chapter starts here.**, client **Land Power** with original **Radiant / Radiant Terra** project context, developer **Inoficia**, internal **M_Inoficia_RL**, package **radiant-terra-demo**. This baseline makes no branding changes. Stage remains D11 until D12 is implemented.

Designed & developed by Inoficia.

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Use http://127.0.0.1:5183/ to retain the existing saved demo origin. A clean dependency installation uses `npm ci`; verification uses `npm run check`; production preview uses `npm run preview` on port 4183. Port 5173 belongs to a separate application and was not touched. No Git repository is present; D11-R01 remains the precise file-hash checkpoint.

No fundamental prerequisite blocker was identified in this pass. D12 implementation and acceptance remain pending the remaining sections; this document is not a readiness declaration.
