# Radiant Terra — D03 technical notes

Checkpoint: **D03-R01**, 23 November 2026  
Client: Radiant · Developer: Inoficia  
Internal project identifier: M_Inoficia_RL  
Real Estate & Communities · Your next chapter starts here.  
Package: radiant-terra-demo 1.0.0

Designed & developed by Inoficia.

## Baseline and architecture

D03 extends the actual D02-R02 application. Baseline lint, all 98 tests, TypeScript and Vite build passed. The running server returned HTTP 200 on 5183. See D03-BASELINE.md and verification/d03-baseline.txt. No scaffolding, backend, new dependencies or lockfile replacement was required.

| Concern | Sources |
| --- | --- |
| Campaign list/editor/preview | components/Campaigns.tsx, marketing.css |
| Current offer and protected values | domain/offers.ts |
| Campaign lifecycle/validation/history | domain/marketing.ts |
| Additive migration | data/marketingMigration.ts |
| Campaign decoding | persistence/marketingStorage.ts |
| Role state/history decoding | persistence/workspaceStorage.ts |
| Marketing async operations | services/mockMarketingService.ts |
| Shared exact pricing | domain/pricing.ts |
| Quotes, bookings, idempotency | domain/quote.ts, booking.ts, attempts.ts |
| Existing inventory | domain/workspace.ts, components/Workspace.tsx |
| Shared persistence and cancellation | persistence/demoStorage.ts, services/mockRuntime.ts |
| Focused checks | tests/marketing.test.ts plus existing test files |

## Storage conversion

The storage key radiant-terra-demo:v1, dataset version 1, paise representation and all existing IDs remain. catalog.marketing adds version 1, campaigns and protectedOffers. Campaigns contain ID/revision, title/message, ventureId or null, explicit targetPlotIds, discountBasisPoints or null, lifecycle state, timestamps and optional legacyOfferId.

Absent marketing data triggers one deterministic conversion after the existing plan/rate migrations and purchase decoding. For each venture, the legacy campaign/offer must map unambiguously. Its active percentage/content becomes converted-{legacyCampaignId}-{ventureId}, scoped to current unallocated plots. Held/Restricted remain targets. Existing allocated records receive protected offer terms; accepted purchases always resolve from their own full snapshots. The two opening seed campaigns preserve the former 2% offer and coverage.

Existing catalog.campaigns/offers are retained historical source records. They are never used by the current resolver. The legacy SAMPLE_OFFER fallback is confined to decoding older accepted receipts that had no saved offer field; it is not used for current quotes.

D03 does not rewrite accepted IDs, venture/plot/customer details, amounts, loans, events or attempts. Existing D02 edits, premiums, effective rates, bank fields, revisions and history remain intact. The decoder normalizes deterministically and repeated loading performs no second migration write. Unsupported campaign versions, foreign/missing/duplicate targets or conflicting saved Active scopes retain original bytes and produce a readable error. Reset alone restores seeds.

## Canonical pricing and protection

offerForPlot is the sole current campaign resolver. It checks an accepted purchase first, then seeded allocation protection, then at most one Active campaign explicitly targeting the plot. No match returns a named zero-discount offer. Duplicate Active coverage is an error, not a winner-selection rule. currentPrice/pricedPlot keep allocated displays on accepted plot attributes and price terms.

Percentage input is parsed to integer basis points (0.01–99.99%). Existing whole-foot dimensions and whole-square-yard area precision remain. priceFor uses BigInt intermediates, rounds the base-only discount half-up once to integer paise, adds premium afterwards and caps booking at INR 50,000. Positive representable sales are checked before activation.

Quote identity includes material plot/venture attributes, calculated price components and the resolved offer snapshot (campaign ID, relevant campaign revision, title/message/scope and percentage). No-offer identity changes when a campaign activates. Global state revision is excluded so unrelated drafts do not invalidate quotes.

Committed booking requests replay before current campaign/availability validation, after customer identity, reset generation and request-content checks. Service retries use the current role epoch only for an already identified original request, while still cancelling role changes during that retry. Missing/different quote or context metadata conflicts with an existing request; the purchase/ledger decoder separately validates shared historical fields.

Small necessary D01 protection repairs: direct confirmBooking now also rejects a different active customer context, matching the existing async service; committed retry ordering supports ended campaigns; omitted quote/context metadata can no longer bypass request identity.

## Roles and mutations

The existing Inventory staff profile is preserved. workspace.marketingStaff adds Marketing Team (Demo), campaign-editor. The context mode is customer/staff/marketing, with its existing epoch. profileId remains a customer. Inventory services require staff; Marketing services require marketing; customer booking requires customer. Allowed fields are checked at domain boundaries.

Marketing operations carry campaign ID, expected revision (null for create), actor, role epoch, generation, stable request ID, action and intended fields. After the common 850 ms delay, the store rereads localStorage. Final permission/reset/revision, lifecycle, target allocation and overlap checks run synchronously in the same callback as the dataset write. Booking, Inventory and Marketing use the same optional Web Lock.

Draft/Paused saves allow missing activation requirements but reject invalid supplied values. Active/Ended configuration cannot be edited. Pause/End carry no configuration patch. Activate/Resume revalidate completeness, positive prices, at least one available unallocated target and disjoint Active scope (including unavailable targets). Previously selected allocated references can remain or be removed, but cannot be newly selected.

Campaign mutation, revision, original successful operation result and one grouped history event persist together. Successful replay returns its original campaign result even after later transitions; request IDs cannot be reused with different payloads or across Inventory/Marketing ledgers. Unchanged saves are no-ops. Failed simulation consumes only nextMarketing and increments dataset revision; no campaign/history/transaction is changed. Real writes publish state only after success.

The existing bounded history now supports campaign entries with action, actor, timestamp and readable before/after fields. Keep the latest 50 groups across both staff roles. Minimal inventory replay entries and original marketing results remain until reset.

## UI and testing limits

The same Workspace contains Inventory and Campaigns landing views, selected by Demo Controls. Marketing has one editor with inline candidate preview; no separate preview page. Native dialog focus return, labelled fields, visible focus, retained conflict drafts, dirty-navigation prompts and narrow-screen layouts are reused/extended.

The default local ports remain 5183 and 4183; 5173 is untouched. No external integration or deployment is included. Browser-only roles/localStorage are not authentication or production isolation. Same-origin tabs share role/data; nonparticipating writers and other devices are not locked. See ACCEPTANCE-D03.md for actual verification and native Print/PDF limitations.

Designed & developed by Inoficia.
