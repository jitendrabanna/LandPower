# D13 foundation inspection — 25 November 2026 IST

Historical baseline note (captured before implementation). Scope then received: D13 introduction and section 1. The user confirmed that further sections are coming. This record documents inspection and baseline verification; it does not claim D13 implementation or readiness. No application source, permission or business-data changes have been made for D13 yet.

## Verified foundation

- Project: `D:\Radiant Terra\radiant-terra-demo`, D12-R01. All **467/467** manifest file hashes matched before work; no pre-existing source changes were found.
- No applicable AGENTS.md was found in the project/workspace or its checked parent locations.
- Existing React/TypeScript/Vite packages, lockfile, scripts and storage key `radiant-terra-demo:v1` remain unchanged.
- Baseline `npm run check`: **572 tests passed; 0 failed, skipped or cancelled; lint, TypeScript and production build passed**. Full output: [verification/d13-baseline-check.txt](verification/d13-baseline-check.txt).
- Pre-existing Vite advisory: minified JS 984.06 kB / gzip 265.08 kB exceeds the 500 kB advisory threshold. Build succeeds. No additional test failure was found.
- Existing local app runs at `http://127.0.0.1:5183/`. The unrelated application at port 5173 was not touched.
- Browser baseline: Radiant Terra branding/descriptor/tagline/developer credit, D12 published Homepage and Meadows presentation, three global FAQs, live 2% campaign, plot browsing and prepared customer are visible. Demo Controls exposes the seven existing staff profiles. Marketing opens Campaigns, then Website Content reads the existing Published Homepage. Returned to the customer site without editing/submitting/resetting. Only ordinary profile/view context changes occurred.

## Existing identity and access sources

`DemoState.profileId` selects a prepared customer, including while staff mode is active. Staff identity is currently derived separately from `workspace.context.mode` and department constants, rather than a single mutable staff registry. `workspace.context.epoch` and `generation` provide profile/reset cancellation. `runMockRequest` subscribes to those values; later modules also use view/session guards.

| Department | Current identity / role | Source and protected paths to integrate |
| --- | --- | --- |
| Inventory | inventory-team / inventory-editor | `workspace.ts`, `mockWorkspaceService.ts`, Workspace component and original receipt allocation protection |
| Marketing | marketing-team / campaign-editor | `workspace.ts`, `marketing.ts`, `mockMarketingService.ts`; D12 `websiteState.ts`, reads/mutations and `WebsiteEditorSession` |
| Sales | sales-team / sales-editor | `sales.ts`, `mockSalesService.ts`; enquiries, visits, quotation detail/print, replay and Sales plan choices |
| Finance | finance-team / finance-editor | `paymentPlans.ts`, `finance.ts`, `mockFinanceService.ts`; collections access/read/receipt services; shared D08 coordination |
| Documentation | documentation-team / documentation-editor | `documents.ts`, `mockDocumentService.ts`; case/submission/summary reads; registration access/requests, handover summaries/completion and preview/print |
| Customer Support | support-team / support-editor | `supportTypes.ts`, `supportState.ts`, `supportAccess.ts`, `mockSupportService.ts`; private notes, update history and operation recovery |
| Management | management-team / management-reader | `managementTypes.ts`, `requireManagement`, `ManagementSession`; capture, accepted snapshot, detail, export preparation and final download validation |

D08 actor resolution is in `bankShared.ts`; source/referral/sample checks are in `bankAccess.ts`/`bankViews.ts`, mutation/replay in `bank.ts`, and async/recovery services in `mockBankService.ts`. Customer consent remains customer-only. D09 has additional direct helpers in `registrationRequests.ts`, `registrationReadiness.ts`, `registrationReads.ts`, `handoverSummaries.ts` and `handoverCompletion.ts`. Pure financial/evidence projections are also reused by narrower D09–D11 readers and must not be replaced by a competing calculator.

`App.tsx`, `Header.tsx`, `DemoControls.tsx` and workspace components contain fixed mode/label/landing decisions. The original booking receipt is selected in App with customer/Finance mode checks; D04/D06/D07/D09 preview and print components read their own services. D11 has a final `validateDownload` boundary in addition to export preparation. These paths need current access checks, not merely hidden navigation.

`readPlanChoices` currently validates a venture and returns active public plan selections without a staff capability guard. Its customer booking use and Sales quotation use must be distinguished when D13 capabilities are specified.

## Persistence and historical actor risks

- `workspaceStorage.ts` requires fixed Inventory/Marketing identity/name/role and reconstructs those staff objects. Its history decoder also requires event actors to match department constants and reconstructs them. Simply editing a display label would therefore break decoding or rewrite event-time labels unless current identity is separated from frozen history.
- `salesStorage.ts`, `financeStorage.ts`, `managementTypes.ts:readManagement`, `supportState.ts:readSupportState`, and document validation similarly assume fixed prepared identities. Supported older datasets seed missing department configuration; these must not recreate a disabled/reassigned staff member during D13 loading.
- D02–D06 grouped change history contains actor name/role snapshots. D10 messages/events/resolutions/publications and D12 creator/save/publication/history records also contain actor snapshots. Preserve these as event-time evidence.
- Several D06/D08/D09 records retain actor IDs only, and validators compare them with fixed department IDs. Do not invent historical names or reinterpret an old action using a staff member's new role. New-actor support must retain legitimate historical identities and evidence fingerprints.
- Existing durable operation/recovery identities contain actor IDs and reset generation; transient profile/view counters belong to invocations. Revoked access must be checked before returning protected replay/recovery results. D11 snapshots and D12 private previews need invalidation as well as new-service checks.

These are integration points for the requested D13 access functionality, not evidence that the earlier fixed-profile demo foundation is missing. Exact new fields, role-change rules and safeguards await the remaining sections.

## Public contact and content ownership

No existing global public support email/phone/address source or contact block was found in `src`/`public`. The shared footer is `Footer` in `src/components/Header.tsx`; it currently renders only `BRAND.disclaimer` and `BRAND.credit`. Customer contact data exists for transactions and is not a default source for D13.

D12 defaults/approved public asset manifest are in `src/data/websiteDefaults.ts`; current resolution is `websiteReads.ts:resolveWebsitePublic`. The one global FAQ area is rendered by `WebsitePresentation.tsx` within `PlotBrowser.tsx`, before the shared footer. These remain Marketing-owned content, separate from the three shared contact-display fields specified in the D13 introduction. No public contacts were fabricated or extracted from customer/staff records.

## Unrun at the baseline checkpoint

No D13 acceptance tests, new permission behavior, administration UI, migration or contact-field implementation has been claimed. Those depend on the remaining supplied requirements. No destructive reset, external integration, native print or new download was performed in this baseline inspection. Prior D12 review evidence and browser-local data remain available.

Designed & developed by Inoficia.

## Implementation follow-through

All D13 sections 1–15 were subsequently received and implemented. Current results and limitations are in HANDOFF.md and ACCEPTANCE-D13.md; the earlier statements above describe only the untouched baseline. Required integration repairs replaced seed-ID/name authorization, preserved recorded actor snapshots, guarded Sales plan choices and protected print/download preparation, and connected legacy supported identity metadata to the canonical registry. No financial evidence or commercial terms were reconstructed.
