# D12 browser verification — 25 November 2026 IST

Application: **http://127.0.0.1:5183/**, existing saved browser origin. Chromium in-app browser, desktop 1265 px content width and temporary 390×844 viewport (375 px content excluding scrollbar). The override was reset afterward. Port 5173's separate application was untouched. No Reset Demo or new customer transaction was performed on this saved dataset.

## Observed results

- Baseline public defaults, fixed brand/navigation, current offers and plot booking protection worked before D12 publication. The earlier checkpoint's display identity was Land Power; the latest D12 exact branding is now Radiant Terra / Real Estate & Communities with the unchanged tagline/developer credit and separate Demo badge.
- Marketing selection opened **Campaigns**. Website Content appeared beside it. The saved editor supports Homepage and the existing venture selector, without a new role or portal.
- Authored Homepage fictional heading/introduction, safe Explore Plots CTA and three concise FAQs through normal services. Preview displayed **Staff preview - not published**, exact version/revision, canonical saved text and a disabled CTA. Moving a FAQ retained its content/order. Public FAQs expand with Enter.
- Save & preview, Publish, correction, discard and history worked on desktop. Unsaved edit disabled Publish; a fresh preview was required. Dirty scope navigation prompted Keep editing/Discard changes, then used the requested destination.
- Saved a Homepage correction, deliberately entered the customer site, and confirmed the prior introduction remained public. Returned to the same saved Draft and obtained a fresh protected preview.
- Section 15 failure sequence: saved/previewed Homepage v5, set **Next website content action → Failure**, clicked Publish. The visible result stayed **Published with a draft**; current-public panel showed the old introduction, exact saved v5/revision 1 preview showed the correction. No success claim or pointer replacement occurred. Fresh preview plus a new Publish action succeeded.
- Earlier Homepage v1/v2/v4 publications and their original actor/times remain in Marketing history; unpublished v3 was explicitly Discarded. Current Homepage is v5. A separate River Oaks literal-text Draft was saved/previewed then discarded; that never-published venture still uses defaults.
- Saved `<strong>Fictional plain-text check</strong>` in that internal Draft. Preview heading's DOM contained that literal text with **zero child elements**; Markdown-like text remained literal. It was never published.
- Radiant Meadows presentation v1 was published with distinct supplementary copy, the existing generic landscape illustration and fixed Enquire action. Read-only current Inventory name/locality/region/description appeared separately; Homepage FAQs in venture preview came only from current public Homepage content.
- Through **Inventory**, saved Meadows short description “Fictional demo venture for exploring plots and purchase tracking.” Public D02 description updated beside the unchanged published venture copy. Through **Campaigns**, paused and resumed Meadows' existing 2% campaign. Public campaign card disappeared while paused and returned on resume, without CMS publication. These intentional D02/D03 demonstration actions have their own real local history; the campaign finishes Active with its original terms.
- Public Enquire opened the existing D04 form with Aarav's prepared identity and **Radiant Meadows, no plot selected**. It was closed without submitting. CMS navigation created no enquiry/payment/booking. Actual submission/deduplication/ownership/unattributed-source behavior is tested through isolated D04 domain/service fixtures.
- Narrow-screen keyboard editing reached the introduction textarea via Tab, saved/previewed a FAQ correction, then published with Enter. DOM `scrollWidth == clientWidth == 375`; no horizontal page overflow. Published introduction, CTA, venture content and global FAQs remained visible; focus outline and text status labels were inspected.
- Public page reload retained the current publication/FAQ order. Final local preview is available at the original origin, in customer mode.

## Earlier data observed unchanged after CMS actions

Management recaptured **113 bookable plots; 1 confirmed purchase; INR 10,34,251.30 verified collected; INR 0.00 outstanding**, matching the baseline. Registration recorded 1, staff handover 1, customer acknowledgement 1, current follow-up needed 1 remain distinct. HDFC Under review 1, Support open 1/closed 1 remain. No new enquiry appeared. Source records/metrics are additionally compared deeply in `website-preservation.test.ts` across populated fixtures.

## Repairs found during verification

1. React StrictMode setup/cleanup replay closed an editor session reused by state initialization. Session creation now belongs to effect setup; cleanup permanently closes that instance. Browser reload/editor entry now completes.
2. A dirty scope change captured a React select event rather than its value. The confirmed transition now captures its desired kind/venture immediately.
3. Existing mobile hero styling hid paragraphs. D12 template copy explicitly remains displayed at narrow widths.
4. During development a Vite transform cache served an empty `useRoute.ts` module. Restarting only the verified project dev server resolved it; full typecheck/build and fresh browser reload pass. The historical console entry at 03:56:56Z remains in the browser log; no later error was observed in the completed walkthrough.

No prerequisite financial/document/business records were repaired or reconstructed. Source data ownership stays in D01–D11.

## Screenshots

- [Desktop public presentation](screenshots/d12-public-desktop.jpg)
- [Marketing workspace](screenshots/d12-workspace.jpg)
- [Failed Publish, old public and saved Draft together](screenshots/d12-failed-publication.jpg)
- [Mobile editor](screenshots/d12-mobile-editor.jpg), [saved preview](screenshots/d12-mobile-preview.jpg), [public Homepage](screenshots/d12-mobile-home.jpg), [public FAQ](screenshots/d12-mobile-public.jpg), [prefilled enquiry](screenshots/d12-mobile-enquiry.jpg)
- [Preserved Management totals](screenshots/d12-management-preserved.jpg)

Screenshots capture actual UI stages; some earlier images precede the final v5 prose correction. The live preview and saved history establish current content.

## Unrun / limitations

Approved-image network-load failure was not fault-injected in the browser; its accessible fallback is implemented, and missing/foreign manifest IDs are covered by service/domain rejection tests. Actual concurrent browser tabs, a physical mobile device, screen-reader audit and OS printing were not run for D12. Controlled service/store sequences cover races, role/scope/reset invalidation, storage failure, lost responses and recovery. No destructive reset was performed on the user's review dataset; reset tests use isolated memory stores. No external deployment or live integration was attempted.
