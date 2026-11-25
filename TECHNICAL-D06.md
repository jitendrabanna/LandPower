# D06-R01 technical checkpoint

23 November 2026 IST. Brand/client: Land Power (original Radiant / Radiant Terra). Real Estate & Constructions. Your next chapter starts here. Developer: Inoficia. Internal project identifier: M_Inoficia_RL. Package: radiant-terra-demo.

Designed & developed by Inoficia.

## Foundation and changes

D05-R01 existed and ran: 216 tests, lint, TypeScript and build passed. No fundamental or small prerequisite repair was required. D06 uses the established React/TypeScript/Vite dependencies, lockfile, 850 ms mock runtime, modal/dirty-navigation patterns, currency/IST helpers, routes and brand constants. No backend, file storage or document-generation package was introduced.

New domain contracts/logic: documentTypes.ts, documents.ts and data/documentSamples.ts. Additive persistence: documentStorage.ts. Typed read/mutation boundary: mockDocumentService.ts. UI: Documents.tsx, DocumentCommon.tsx, DocumentSummary.tsx and documents.css. App, Header, Demo Controls, route, Account and booking commit extend the established views. Brand stage is D06; customer-approved Land Power identity is unchanged.

Browser feedback led to three integration repairs before acceptance: avoid remounting an editor on delayed catalogue reload, give Documents and PaymentSchedule distinct React keys, and disable case actions until the refreshed saved revision arrives after a save. A summary note captures its loaded case/version revisions when editing begins, preserving stale-edit detection rather than silently applying a newer revision to an old note.

## One saved model and migration

The storage key and outer dataset stay `radiant-terra-demo:v1`. The additive documents section has version 1, Documentation profile, checklist families/versions, cases, immutable submissions/reviews, summary versions, acknowledgements, public events, independent failure flag and committed-operation outcomes.

Only an absent documents section receives seed configuration. Stable Active fictional checklists contain Required customer/address sheets and Optional support note. Initial fixture timestamps are deterministic; migration-created case shells use the real migration timestamp and system-init origin. Valid legacy confirmed bookings are checked against their successful booking attempt, matching owner/plot/venture, payment/receipt references and recorded events. Seeded Booked inventory is insufficient. Legacy shells remain unassigned and generate no fake submission/acceptance/publication/acknowledgement history. Repeated loading preserves intentional retirement, unassignment and all existing D06 data.

Validation checks unique booking links, owner relationships, family/version limits, fixed checklist snapshots, current submission pointers, sequence/category links, terminal review uniqueness, current publication pointers and acknowledgement publication. Malformed/unsupported data remains recoverable in its original storage bytes, never silently repaired or reset. Previous accepted schedules stay unchanged; missing schedules are not retrofitted.

The representative migration test applies actual Inventory and Marketing mutations, creates Sales follow-up/visit/shared quotation, and completes a bank-assisted booking with an accepted D05 schedule. It removes only D06 additions, then compares all prior business records/scenarios on repeated loads. A second fixture covers older missing schedules. New samples/reviews/publications are never manufactured.

## Atomic booking and explicit document mutations

Successful booking creates a deterministic case ID after validating/saving its successful attempt within the same pure mutation. It deep-copies the exact Active venture checklist or records unassigned. Persisted purchase, payment/receipt, allocation, accepted schedule, optional Sales conversion and case are one write. There is no separate document failure step; failed payment creates no case. Existing successful-request replay returns before today's configuration and never reassigns a case.

Explicit document mutations carry actor, operation, reset generation, profile-switch epoch, stable request ID, intended fields and relevant revisions. After delay, the service rereads current storage and performs final validation/write synchronously through DemoStore. Role/ownership/context checks precede successful replay; replay precedes current lifecycle/revision checks. The request fingerprint rejects changed actor/action/payload under one ID. Switching away and back advances the epoch and cannot revive pending work.

New operations validate allowed fields, lifecycle, parent/child links and current revisions before applying the independent document failure scenario. A valid changed action consumes Failure once, stores only scenario consumption and returns a typed error; business changes/pointers/history remain unchanged. Reads/previews/printing, rejected/no-op/existing-record returns and successful replay consume nothing. Actual storage errors publish no optimistic success. A lost write acknowledgement can safely replay its saved outcome.

Successful business changes, pointers, revisions, operation result and controlled public/private events are persisted together. General grouped history remains bounded at 50; submissions, decisions, summaries, acknowledgements and successful outcomes are not pruned. Reset clears intended transactions/document records, restores coherent sample configuration and invalidates pending work across all modules.

## Samples, projection and readiness

The allowlist has exactly six generic fictional text fixtures. Mutations accept only a known matching sampleAssetId; no URL/path, upload bytes or base64 is accepted. Versioned submission metadata references that catalogue. Generic fixture content is public application data; contextual access protection is not private cloud/file storage.

Reviews bind the exact current Submitted version and case/item. One terminal decision is appended per version; correction requires a public message while internal notes remain separate. Replacements start Submitted and preserve all earlier versions/decisions. Readiness derives only from accepted current Required items. Missing assignment has unavailable counts; corrupt pointers/checklists cannot yield completion.

Customer services resolve record → case → payment-backed booking → owner, verify all supplied parent IDs, and construct explicit public responses. Customer timelines contain controlled document events; private review notes, audits, configuration Drafts and unpublished summaries are excluded. Even two cases with the same owner cannot exchange item/submission/summary references. Staff-only reads and mutations require Documentation mode. Protected previews clear on profile changes, with stale responses ignored.

## Summary source and publication

Summary generation checks accepted money against the stored accepted inputs and validates any genuine accepted schedule using D05's existing reader. It does not calculate a new offer or join current mutable catalogue/plan terms. Required ownership/payment/price evidence must be present. Missing nonessential display values use stable references or Not captured in original booking. Positive historical balance without schedule is unconfigured; zero requires no instalments; corrupt financial data is an error.

The saved content includes display labels/brand/credit/warning, accepted source references and full snapshot, note, format version and generation time. Only the bounded public note is editable in a Draft. One Draft/current Shared version per case is enforced. Share rechecks accepted-source fingerprint and atomically supersedes prior publication. Historical rendering uses saved content; no readiness or today's balance is embedded.

Owner acknowledgement requires explicit true consent for the exact current Shared version. Acknowledgements remain immutable and separate from publication. If sharing wins a race, a new old-version acknowledgement is rejected; if acknowledgement wins, it remains on the old version. Historical committed replay returns its original result without updating current pointers or acknowledging a replacement. UI reloads current state after replay.

## Verification and checkpoint

Final `npm run check`: 252 tests pass (36 D06), lint/TypeScript/build pass. See ACCEPTANCE-D06.md and verification/d06-browser-check.md for exercised and unrun checks. Physical/PDF printing is unverified; saved print view and ownership were exercised. No legal agreement, KYC/bank approval, payment allocation, registration or live service was added.

Checkpoint D06-R01 is the adjacent source/build zip and SHA-256 file; no Git repository exists. This remains a single-browser demonstration with simulated roles and best-effort Web Locks, not production authentication, cross-device coordination or production-safe multi-tab transaction isolation. D07 is outside this checkpoint.
