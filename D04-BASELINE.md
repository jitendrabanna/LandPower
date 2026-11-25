# D04 foundation baseline — Land Power

Date: 23 November 2026 (Asia/Calcutta)  
Project: D:\Radiant Terra\radiant-terra-demo  
Existing checkpoint: D03-R02  
Client: Land Power (original project client: Radiant) · Developer: Inoficia  
Internal project identifier: M_Inoficia_RL  
Real Estate & Constructions · Your next chapter starts here.  
Designed & developed by Inoficia.

## Confirmed instructions

D04 is authorised. The user confirmed that more D04 sections are coming and that the application must keep the approved Land Power branding. Sales workflow implementation is deferred until those sections arrive. Direct self-booking remains required. No D05 work is authorised.

## Actual baseline results

- No applicable AGENTS.md was found at D:/, D:/Radiant Terra, the project root or within the inspected project tree.
- Node v24.18.0 / npm 11.16.0 satisfy the existing package engines.
- npm run check completed with exit code 0: ESLint, 140 tests (0 failures/skips), TypeScript and Vite production build passed.
- Existing http://localhost:5183/ returned HTTP 200 with the Land Power browser title.
- Port 5173 was not modified.
- Evidence: verification/d04-baseline-check.txt.
- No new browser interaction walkthrough was performed in this preflight. Earlier D03-R02 browser evidence remains documented in ACCEPTANCE-D03-R02.md.
- No missing prerequisite or pre-existing check failure was found.

## Located extension points

| Existing responsibility | Files |
| --- | --- |
| Customer browse, booking and ownership | App.tsx; components/PlotBrowser.tsx, BookingDialog.tsx, Account.tsx, Receipt.tsx |
| Current quote, accepted transactions and replay | domain/quote.ts, booking.ts, attempts.ts; services/mockBookingService.ts |
| Inventory role, fields, revisions and allocation | domain/workspace.ts, inventory.ts; components/Workspace.tsx; services/mockWorkspaceService.ts |
| Marketing lifecycle and canonical offer resolution | domain/marketing.ts, offers.ts; components/Campaigns.tsx; services/mockMarketingService.ts |
| Shared state, schema validation and migration | domain/types.ts; persistence/demoStorage.ts, catalogStorage.ts, workspaceStorage.ts, marketingStorage.ts; data/marketingMigration.ts, riverSourceMigration.ts |
| Exact prices and source SUDA area | domain/pricing.ts, measurements.ts |
| Async cancellation/context and commit | services/mockRuntime.ts; DemoStore.update in persistence/demoStorage.ts |
| Shared brand, roles and navigation | config/brand.ts; App.tsx; hooks/useRoute.ts; components/Header.tsx, DemoControls.tsx |

All paths above are beneath src/. Tests use the existing Node test runner. The established storage key remains radiant-terra-demo:v1 and the package remains radiant-terra-demo. Customer profiles are separate from inventory/marketing roles.

Preserve the imported River Oaks source data, SUDA-based pricing, staff overrides, campaign configuration and all accepted purchase snapshots. D04 has not been implemented or marked ready by this baseline.

Designed & developed by Inoficia.

