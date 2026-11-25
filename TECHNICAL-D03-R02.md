# Land Power — D03-R02 technical notes

Client: Land Power (original project client: Radiant) · Developer: Inoficia  
Internal project identifier: M_Inoficia_RL  
Real Estate & Constructions · Your next chapter starts here.  
Existing package/storage: radiant-terra-demo / radiant-terra-demo:v1  
Designed & developed by Inoficia.

## Baseline and increment

The actual existing D03-R01 project was extended. Baseline lint, 130 tests, TypeScript and Vite build passed. No scaffolding, backend, dependencies, framework, storage identity or lockfile changes were needed. D04 is not implemented.

## Source extraction and precision

Source: https://river-oaks-plot-map.samvitdurga.chatgpt.site/ captured 23 November 2026. Only Phase-II records were imported. The source's measurements.js values override corresponding PLOTS area/side measurements, matching its rendered page. JSON literals were parsed without executing third-party JavaScript.

scripts/import-river-reference.ps1 reproduces extraction from the locally captured reference files. Checked-in data/riverSourceRecords.ts matches that extraction exactly (verification/d03-r02-source-parity.txt). The archive omits the raw page, which includes unrelated Phase-I data and third-party scripts; the typed Phase-II records are sufficient to run offline.

141 source records: 100 Available, 5 Booked, 36 Registered. Each stores plot number, three areas, four side strings, normalized shape or null, customer name and document/date where present. No contact details, owner groups or unrelated source fields are imported.

domain/measurements.ts converts up to six-decimal SUDA areas to integer micro-square-yards using strings/BigInt. Base amount is rounded half-up to integer paise; the existing base-only discount is then rounded half-up to paise. domain/pricing.ts remains the shared calculation. Imported dimensions are four source sides, not an inferred rectangle. Legacy rectangular plots retain their original model.

## Additive persistence and allocation

data/riverSourceMigration.ts applies sourceRevision river-oaks-source-2026-11-23 once, after the existing plan/rate/marketing migrations. It attaches sourceRecord/sourceMissing, updates current River Oaks area/dimensions/status and increments revisions. Stable IDs, geometry, per-plot rate/premium overrides, display numbers, bank metadata, staff history, campaigns and other inventory remain. Purchases, payment/receipt IDs, loan requests, timelines, request ledgers and accepted snapshots are not rewritten.

Confirmed demo allocations override source status. Source Booked/Registered records remain allocated even if initialStatus is forged as Available. No source row creates a demo transaction. Protected offer references are retained when migration makes a plot allocated; accepted purchase pricing always uses its snapshot.

Plots 142–143 have no corresponding source records. They remain mapped and restricted. A false Available flag cannot make them bookable. Plots 73–76 have valid area/side measurements but null shapes; cards label the graphic schematic rather than inventing a supplied outline.

The current source supersedes historical photo mortgage markings. Existing bank notes remain stored. They are not displayed as verified current bank status or manufactured release evidence for imported plots. Unimported legacy mortgage services/editors remain covered by regression tests.

The decoder rejects unknown source revisions, conflicting area/dimension values and malformed records while retaining original storage bytes. Repeat loading is a no-op. The normal shared persistence writer commits coherently; reset invalidates pending work.

## UI and branding

config/brand.ts is authoritative. BrandLockup.tsx frames the unchanged supplied PNG as the emblem beside accessible company text. Its SHA-256 matches the original:
5AEB045703B4AFE19D4D9C30FB680AEEA2EE2C9BD269A3C0A26E59D713FCC293

RiverOaksMap.tsx retains photo-traced SVG geometry, roads, parks, compass, find, zoom and drag. PlotSourceDetails.tsx provides the same measurement/customer card in the hover/pinned map card, selection panel and Inventory drawer. The card is within the expanded dialog's DOM to remain above the modal. Unpinned hover cards do not intercept clicks on other controls; click/tap pins them. Keyboard focus and arrow navigation are supported.

Imported dimensions are read-only in Workspace. Current/accepted area differences are explicitly explained; accepted demo pricing is labelled separately. Source Registered status is distinct from the Not started registration milestone of demo purchases.

Land Power branding replaces public Radiant Terra naming, while folder/package, storage namespace, existing purchase references and internal M_Inoficia_RL remain. No real identity/payment/bank/government/messaging services or deployment were introduced.

## Verification

See ACCEPTANCE-D03-R02.md and verification/d03-r02-check.txt. 140 tests cover existing workflows plus source counts/fields, fractional exact pricing, migration with completed purchases/history, missing/protected plots, stale quotes, null shape handling and corrupt-data preservation.

The application remains a single-browser simulation, not production authentication, cross-device coordination, production-safe multi-tab locking or a survey system.

Designed & developed by Inoficia.

