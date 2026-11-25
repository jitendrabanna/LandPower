# Radiant Terra — D02 baseline inspection

Status: **Historical baseline verified before D02 changes.** The completed increment and actual final results are in HANDOFF.md and ACCEPTANCE-D02.md. This baseline does not claim client approval of D01.

Client: Radiant  
Developer: Inoficia  
Internal project identifier: M_Inoficia_RL  
Brand: Radiant Terra · Real Estate & Communities  
Tagline: Your next chapter starts here.  
Project: `D:\Radiant Terra\radiant-terra-demo`

## Actual project and checks

The existing D01-R02 React/TypeScript/Vite application is present. No applicable AGENTS.md was found in the workspace ancestry or project sources. Existing package scripts and lockfile were inspected; no dependency installation, framework replacement or scaffolding was needed. Node 24.18.0 and npm 11.16.0 satisfy the project's declared prerequisites.

`npm run check` was run before D02 feature changes:

| Check | Observed result |
| --- | --- |
| ESLint / React Hooks | Passed, zero warnings |
| Focused tests | 69 passed; zero failed, skipped or cancelled |
| TypeScript | Passed |
| Vite production build | Passed; 51 modules |
| Existing local server | `http://localhost:5183/` returned HTTP 200 with the Radiant Terra application document |

No baseline prerequisite blocker or failing existing check was found. The server was reused and left running. Msol/MsolRAG's port 5173 was not changed. This baseline did not repeat browser interactions or native printing. The D01-R02 browser evidence remains in `REVISION-D01-R02.md`; native Print/PDF output is still unverified.

## Existing journey and integration points

- `App.tsx`, `useRoute.ts` and `Header.tsx`: Explore Plots, My Account / My Purchase and receipt navigation; there is no implemented Workspace route yet.
- `PlotBrowser.tsx`, `RiverOaksMap.tsx`: shared saved catalog supplies layout/list, filters, totals and selected details. River Oaks has 143 photo-traced numbered parcels; Meadows has 20 fictional plots. River Oaks areas/dimensions/prices are labelled demo inputs and its traced geometry/facing are approximate.
- `BookingDialog.tsx`: editable prepared customer contacts, validation, funding choice, one confirmation action, asynchronous loading/failure/retry states.
- `Account.tsx`, `Receipt.tsx`: ownership-filtered purchases, separate booking/payment/loan/registration states, saved event timeline and printable demo receipt.
- `sampleData.ts`, `seedCatalog.ts`: Aarav Demo and Meera Demo, fictional contacts, two fictional banks and initial catalog. Earlier A-series accepted purchases remain separate from the numbered River Oaks inventory.
- `pricing.ts`: integer-paise calculations with exact intermediate arithmetic; base-only percentage discount, fixed premium and booking amount capped at INR 50,000.
- `mockRuntime.ts`, `mockDatasetService.ts`, `mockBookingService.ts`: consistent 850 ms simulated delay, cancellation, generation checks and latest-state reads. Booking uses stable request IDs and best-effort local-tab Web Locks.
- `DemoStore` and catalog/attempt decoders: one versioned `radiant-terra-demo:v1` dataset, revision/generation tracking, subscriptions and browser storage-event synchronization. Existing profiles, transactions and accepted snapshots must remain intact.
- `booking.ts`: a successful transaction atomically saves purchase/payment/receipt references, accepted customer/venture/plot/offer/price snapshots and timeline. Current availability derives Booked from saved purchases.

## D02 implementation considerations

The forthcoming forms should update the existing saved catalog through validated mutations, using the same pricing and inventory queries as the customer experience. Catalog updates must not rewrite accepted snapshots or release a plot linked to an existing purchase. Stable IDs and photo parcel geometry must not be accidentally reassigned.

Once staff can edit inventory during an open customer booking, a changed price or plot needs an explicit review/cancellation safeguard: the D01 drawer captures a plot when opened while confirmation reads the latest catalog. This is a D02 integration requirement to address when implementing editable inventory, not a failing D01 baseline test.

No application functionality, dependency versions or browser-saved records were changed by this baseline inspection. D01-R01 and D01-R02 delivery archives remain untouched. The user confirmed additional D02 sections will follow; feature implementation awaits those requirements. D03 remains outside the authorised work.

Designed & developed by Inoficia.
