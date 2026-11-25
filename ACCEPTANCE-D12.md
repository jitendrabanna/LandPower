# D12 acceptance — D12-R01

25 November 2026 IST. Supplied sections 1–15 inspected. **43 Pass · 0 Fail · 1 Not run in full.** No material core blocker remains. The partial unrun condition is an approved image's actual network-load failure in the browser, not asset validation or literal-text rendering.

Baseline: 430/430 D11-R01 checkpoint hashes matched; 541 tests, lint, TypeScript and production build passed. Final: **572 tests passed, 0 failed/skipped/cancelled; lint, TypeScript and Vite build passed**. D12 adds **31 focused cases** (14 domain, 12 async service, 5 source/preservation). [Full output](verification/d12-final-check.txt), [foundation/source map](D12-BASELINE.md), [browser evidence](verification/d12-browser.md).

Evidence abbreviations: **Domain** = `tests/website-domain.test.ts`; **Services** = `tests/website-services.test.ts`; **Preservation** = `tests/website-preservation.test.ts`; **Browser** = recorded native/browser automation above. Earlier tests remain in the existing `npm run check` suite. These are actual executed checks, not checklist claims based only on source presence.

| # | Result | Check and concise evidence |
| --- | --- | --- |
| 1 | Pass | D01–D11 modules, source ownership, storage, scripts and tests inspected; baseline and original hashes recorded. No missing foundation. |
| 2 | Pass | Current exact Radiant Terra, descriptor/tagline/credit, Demo and navigation verified in Browser; captured historical brand content retained. |
| 3 | Pass | Marketing lands on Campaigns; Website Content adjacent. Domain/Services reject customer and every other staff role, including Management. |
| 4 | Pass | Baseline public content works. Domain virtual family and Services read-only tests compare state/writes and unchanged scenario. |
| 5 | Pass | Domain rejects unknown/moved scopes, duplicates and pointer mismatches; deterministic home/existing-venture keys, one Draft/Published. |
| 6 | Pass | Domain exercises types, bounds, canonical trim, incomplete Draft and publication validation; Browser saved canonical text. |
| 7 | Pass | FAQ bounds/duplicates/foreign IDs and retained IDs covered by Domain. Browser adds/reorders three entries; complete empty publication tested. |
| 8 | Pass | Preservation changes D02 name/locality/description with accepted snapshots/CMS unchanged. Browser D02 description update appears live beside published venture copy. |
| 9 | Pass | Preservation exercises D03 resume/pause/end and exact current resolver with frozen purchases/CMS. Browser pause/resume immediately removes/restores public offer. |
| 10 | Pass | Shared current-price/bookability remains in source components; Preservation checks stale quote rejection and booked protection. CMS rejects commercial/transaction fields. |
| 11 | Pass | Populated D10 publication/private review fixture excluded from public CMS DTOs; Marketing cannot use D10 protected version lookup. No D10 input/import exists. |
| 12 | Not run | **In full:** Browser verified literal HTML-like/Markdown text, zero child elements; Domain rejects paths/URLs/private/unknown assets and removed manifest membership. Approved image renders. Actual network image-load failure fallback was not fault-injected. |
| 13 | Pass | Domain publishes empty optional arrays/null image/NONE CTA as complete choices, without old/default resurrection. |
| 14 | Pass | Domain scoped first-save/revision/no-op tests; Services coalesced identical requests create one version/event/result. No-op retains Failure. |
| 15 | Pass | Services require exact live-session preview. Browser Save & preview shows version/revision/canonical content; venture preview uses public Homepage FAQs. Read-only preview causes no save/scenario. |
| 16 | Pass | Domain changed revision/review/pointer conflicts. Browser editing after preview disables Publish, requiring fresh saved preview. |
| 17 | Pass | Domain coherent publish asserts frozen payload, publication metadata, supersession, pointers and one result/history event. Browser success after durable save. |
| 18 | Pass | Domain old payload/time preserved and old publish replay cannot reinstall. Browser correction stays private through explicit customer transition, then publishes. |
| 19 | Pass | Browser local cancel/dirty discard and saved-Draft confirmation; Domain retains Discarded content and rejects publication discard. |
| 20 | Pass | Browser earlier v1 Superseded content and original actor/time inspected; current Inventory context explicitly labelled. Marketing-only Domain history guards. |
| 21 | Pass | Domain Draft/Discarded-only defaults; Superseded evidence without pointer => UNAVAILABLE. River Oaks literal Draft discarded without publication. |
| 22 | Pass | Domain corruption matrix: absent/wrong-family/missing pointer, duplicate current version, malformed payload/time, lost publication pointer. Services real read failure produces no fabricated default. Core browsing independent in UI. |
| 23 | Pass | One Homepage DTO supplies hero/FAQs; Domain exact family/preview relationship tests and Browser independent Meadows publication/global FAQ behavior. |
| 24 | Pass | Domain semantic actions/field allowlists reject foreign targets, URLs, customer/transaction fields. Browser Explore Plots and Meadows no-plot enquiry reach existing flows. |
| 25 | Pass | Domain/Services/Preservation compare business state before/after reads, preview/save/publish/discard. Browser CTA form opened/closed without submission; no new enquiry or purchase. |
| 26 | Pass | Browser preview CTA disabled; View customer site restores prepared Aarav identity. Services forbid customer authoring/private reads. |
| 27 | Pass | Preservation invokes normal D04 create twice: exact contextual dedup, owner protected, Unattributed source. Existing Sales retained-text/error tests pass; Browser prefill has no invented plot/campaign. |
| 28 | Pass | Preservation stale current quote rejects after price change; existing booking/payment/allocation/ownership tests remain green. Browser Booked original plot protected. |
| 29 | Pass | Domain/Services direct private read/write/outcome tests deny all non-Marketing profiles before replay. Guessed cross-family version fails. |
| 30 | Pass | Minimal PUBLIC DTO tests exclude Draft text/actors/outcomes; public scope rejects preview and arbitrary version selectors, including staff public calls. |
| 31 | Pass | Separate editor/public lifetimes and DTOs; Services closed editor cannot read/replay privately. Browser customer transition shows old public copy only. |
| 32 | Pass | Domain/Services scenario invariants cover reads/no-op/conflict/invalid/replay/obsolete work; populated Preservation compares every earlier control/source. |
| 33 | Pass | Domain failure matrix covers first save/correction/publish/discard, state/history unchanged. Browser failed correction save and section-15 failed Publish retain text, prior public and Draft. |
| 34 | Pass | Services real read failure, precommit write failure and persist-then-throw response loss: no optimistic state, original identity/outcome recovery, no second publication. |
| 35 | Pass | Services reload/re-entry recovery works without new preview of already-published version. Domain old publish after newer correction returns original evidence without pointer rewind. |
| 36 | Pass | Domain failed first save replay with no family, changed payload conflict, one-shot scenario and new deliberate retry. Browser explicit retry succeeds. |
| 37 | Pass | Domain competing Draft and stale review conflicts; Services unrelated inventory update during publication delay preserved without global conflict. |
| 38 | Pass | Services profile away/back, editor leave/reopen, A–B–A, customer mode and reset reject old invocation; Browser dirty scope/profile transitions clear private view. |
| 39 | Pass | Preservation public sequence tickets reject overlap/A–B–A/new publication/reset; guarded public hook checks canonical publication/session before render. Browser publication/reload shows current content. |
| 40 | Pass | Domain additive marker migration, upgraded missing data => unavailable. Supported populated completed-purchase/D10/CMS roundtrip idempotent. Contradictory fixture raw bytes retained with blocker. |
| 41 | Pass | Isolated Services reset clears CMS/outcomes/recovery to defaults, invalidates pending mutation/public read and pre-reset ID. Review browser dataset was not reset. |
| 42 | Pass | Deep populated source/scenario comparison and identical D11 snapshot before/after CMS. Browser Management totals/milestones match baseline; D02/D03 demo actions explicitly separate. |
| 43 | Pass | Browser desktop and 390 px editing/preview/publish, keyboard Tab/Enter, FAQ order/accordion, dirty warnings, failure/retry, scoped entry and no horizontal overflow. |
| 44 | Pass | Actual results, limitations, source locations, screenshots, walkthrough and file-hash checkpoint/archive supplied. Earlier failed development checks and their fixes remain recorded. |

## Known limitations and unrun checks

- Existing Vite large-bundle advisory remains (~984 kB minified, ~265 kB gzip). This is not a build failure. No new dependency or lockfile change.
- Image network-load fallback, actual concurrent browser-tab authoring, physical mobile devices, broad assistive-technology/browser combinations and native printing were not exercised for D12. Controlled service/store races and fault sequences pass. No distributed lock/security guarantee is claimed.
- Local prepared profiles/localStorage demonstrate roles; they are not production identity or server authorisation. Browser storage can be lost/edited outside the app. Invalid retained evidence is flagged rather than silently repaired.
- Single-runtime final validation/save is synchronous; existing participating Web Locks/storage behavior remains. No cross-device transaction system, real CMS host, payment/bank/government integration or deployment was added.
- Reset/malformed-data/fault tests used isolated fixtures. Browser walkthrough intentionally changed only D12 content plus the explicit D02 description/D03 pause-resume demonstration. Existing customer transaction history was not rewritten.

Stop after D12. Further work requires explicit review/approval.
