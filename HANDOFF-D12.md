# Radiant Terra — D12 implementation handoff

**D12-R01 · 25 November 2026 IST.** Sections 1–15 are implemented. Core content workflows, public/private boundaries and preservation are verified; no material blocker remains. Stop here for review, repairs and explicit approval before any further module. This does not declare all planned platform capabilities complete.

Client **Radiant** · Developer **Inoficia** · Internal project **M_Inoficia_RL** · Package **radiant-terra-demo** · Existing storage **radiant-terra-demo:v1**.

**Radiant Terra**  
**Real Estate & Communities**  
**Your next chapter starts here.**  
**Designed & developed by Inoficia.**

## Run locally

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Open **http://127.0.0.1:5183/**. The local review server is running at that origin; use it consistently to retain saved browser data. Select **Marketing Team (Demo)** in Demo Controls, then **Website Content** beside Campaigns. Campaigns remains the Marketing landing view. Port 5173's separate application is untouched.

For a fresh extraction, run `npm ci` once before starting. Verified Node **24.18.0**, npm **11.16.0**; requirements remain Node >=24.12.0/npm >=10. The updated `Start-Radiant-Terra.cmd` uses the same project and origin.

```powershell
npm run check
node --test tests/website-domain.test.ts tests/website-services.test.ts tests/website-preservation.test.ts
npm run preview
```

`check` runs lint, all tests, TypeScript and production build. `preview` serves the already-built app at **http://127.0.0.1:4183/**; that is a separate browser-storage origin and does not carry the 5183 walkthrough data automatically.

## Delivered and implementation choices

Website Content supplies fixed Homepage and existing-venture presentation templates. Marketing edits supplementary plain text, ordered highlights, optional approved illustration/alt text, safe semantic CTAs and one global FAQ list. Save & preview shows an exact saved Draft with inert actions. Explicit Publish freezes it and changes the publication pointers atomically. Corrections, internal history and explicit Draft discard preserve earlier publications. Public reads expose only current valid copy, genuine never-published defaults, or a truthful unavailable state.

Live Inventory identity/description, campaign offers, prices, bookability and normal customer transactions remain source-owned. D10 updates stay purchase-gated; D11 metrics exclude CMS activity. Scoped revisions, current-view/profile/reset guards, exact terminal replay, owner-scoped recovery and the independent website-content scenario use the existing store and async services. No new dependency, framework, backend, media download, storage namespace or lockfile change was needed.

The actual D01–D11 foundation was present and passed its baseline. No financial/document/business evidence needed reconstruction. The latest D12 branding instruction is applied to current presentation; previously captured Land Power receipts/summaries remain historical evidence. Verification repaired D12 editor-session setup under React StrictMode, dirty-select destination capture and inherited mobile styling that hid introductory paragraphs. Only this project's stale Vite development cache was restarted. These repairs are described in the [browser record](verification/d12-browser.md).

## Actual verification

| Check | Result |
| --- | --- |
| D11 foundation | 430/430 checkpoint hashes matched; 541 prior tests, lint, TypeScript and build passed |
| Final `npm run check` | **572 passed, 0 failed/skipped/cancelled; lint, TypeScript and build passed** |
| Focused D12 | **31 passed**: 14 domain, 12 async-service, 5 preservation/source cases |
| 44-check acceptance | **43 Pass, 0 Fail, 0 Blocked, 1 Not run in full** |
| Browser | Desktop/390 px, keyboard, Save & preview/Publish, private correction, failed Publish/retry, history/discard, refresh persistence, live Inventory/campaign changes, safe prefilled enquiry |
| Integrity | Role/direct-ID boundaries, malformed publication, first-save failure/replay, stale preview, competing operations, lost response and uncertain persistence, profile/view/reset invalidation |
| Preservation | Populated D01–D11 records/scenarios and D11 projections compared before/after CMS; compatible migration round-trip; contradictory original data retained |
| Existing build advisory | JS 984.06 kB minified / 265.08 kB gzip; successful build with the pre-existing >500 kB advisory |

Evidence: [final check output](verification/d12-final-check.txt), [44-check report](ACCEPTANCE-D12.md), [baseline/source ownership](D12-BASELINE.md), [browser evidence](verification/d12-browser.md). Intermediate failed development checks remain recorded, with their corrections and subsequent passing results.

The partially unrun check is actual browser image-network failure injection. An approved image loaded successfully; literal text/unknown or missing asset membership were verified, and accessible load-error fallback is implemented. Actual concurrent browser-tab authoring, physical mobile devices, exhaustive browser/assistive-technology testing and native printing were not run. Controlled service/store races and storage fault sequences pass. No production authentication, distributed transactions, legal certification, live integration or deployment is claimed.

## Source locations and review

- **Defaults and approved image manifest:** `src/data/websiteDefaults.ts`. Defaults are code fallback, never manufactured publications.
- **Current-content resolution:** `src/domain/websiteReads.ts`, `resolveWebsitePublic`, validates DEFAULT/PUBLISHED/UNAVAILABLE.
- **Shared rendering/composition:** `src/components/WebsitePresentation.tsx` and `src/components/PlotBrowser.tsx`. Homepage copy and FAQs use one result; venture copy is separate from live commercial data.
- **Authoring and lifecycle:** `src/components/WebsiteContent.tsx`, `src/domain/websiteMutations.ts`, `src/services/mockWebsiteService.ts`.
- **Semantic destinations:** `src/domain/websiteNavigation.ts`; no persisted arbitrary URL, customer or transaction payload.
- **Migration/reset:** `src/domain/websiteState.ts`, existing `demoStorage.ts`/`booking.ts`; the original persistence identity is unchanged.

The [README](README.md) covers field limits, permissions, states, source ownership, preview/publication, fallback, CTAs/assets, scenarios, replay/recovery, migration/reset, IST and demo limits. Follow the [ten-step walkthrough](WALKTHROUGH-D12.md): defaults → Homepage save/preview → public isolation → Publish → venture presentation → live source edits → failed publication/retry → history/discard → safe CTA → controlled integrity evidence.

Current review data was authored through normal services: Homepage v5 Published with three FAQs; Meadows presentation v1 Published; earlier publications and discarded work retained. River Oaks has only a Discarded test Draft. The explicit source demonstration changed Meadows' D02 short description and paused/resumed its existing D03 campaign, ending Active with original terms. Those are separate intentional source actions, not CMS side effects. No customer transaction was created or the review dataset reset. The existing settled purchase, receipts, bank stage, document follow-up, registration/handover/acknowledgement and Support history remain intact.

Screenshots: [public site](verification/screenshots/d12-public-desktop.jpg), [Marketing](verification/screenshots/d12-workspace.jpg), [failed Publish](verification/screenshots/d12-failed-publication.jpg), [mobile preview](verification/screenshots/d12-mobile-preview.jpg), [preserved metrics](verification/screenshots/d12-management-preserved.jpg).

## Precise checkpoint

**D12-R01**, with per-file SHA-256 in [CHECKPOINT-D12-R01.json](CHECKPOINT-D12-R01.json). Deliverable archive: **D:\Radiant Terra\radiant-terra-D12-R01.zip**, with a sibling `.sha256` and archive verification report. No Git repository exists here, so the file manifest/archive identifies the exact revision. Browser-local authored data is not bundled; a fresh extraction starts with true never-published defaults. Earlier checkpoints and the [D11 handoff](HANDOFF-D11.md) are preserved.

D12 - Ready for review
