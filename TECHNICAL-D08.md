# D08 Bank & Loan Coordination — D08-R01

24 November 2026 IST. Sections 1–15 are complete and the review handoff is prepared. This document describes the local mock, not HDFC/IDBI API specifications.

## Boundaries

- `bankTypes.ts`, `bankShared.ts`: versioned contracts, exact paise parser, stable demo routes, canonical content fingerprint, actor resolution and typed errors.
- `bankAccess.ts`: immutable source ownership, payment-backed booking checks, D04/D08 alias graph, collisions, exact submission/case/purchase/sample relationships.
- `bank.ts`: clone-based synchronous mutation proposal, permission before replay, stable operation outcomes, immutable package versions, grants, query replies, linkage and recovery handles.
- `bankEvents.ts`: one correlated event path for outbound acknowledgements and explicit mock updates. No arbitrary normal-screen stage setter.
- `mockBankAdapter.ts`: typed public submission/event envelopes. Only the exact authorised public snapshot enters the adapter. This function has no network side effect; a future integration would need separately confirmed requirements and architecture.
- `bankViews.ts`, `mockBankService.ts`: explicit permitted projections and short asynchronous services. Sales sees preparation/status information without protected samples or live collection totals. Finance gets only permitted source context and authorised/submitted samples; customer endpoints verify ownership and parent relationships.
- `bankStorage.ts`: additive versioned migration and conservative validation, retaining original bytes on failure.
- `BankLoans.tsx`, `BankDemoControls.tsx`: shared list/detail, source links, exact review control, recovery, and independent simulation settings.

## Coherent writes and retries

Every invocation binds actor, reset generation and current profile epoch. The epoch changes on switches away and back. After the mock delay the store rereads saved state; final validation, proposed patch and persistence contain no intervening await. Browser Web Locks remain best effort only. Store state is published after `setItem` succeeds.

The business intent fingerprint includes operation, original actor, target/version/query/grant, relevant expected revision and supplied fields. Epoch is invocation context, so an explicitly resumed request can use the current authorised session without changing its original business payload. Role and relationship checks precede terminal-result replay. Replays verify correlated acknowledgement/grant evidence for sends and never apply an old projection to current state. Changed contents under a request ID conflict.

Outbound recovery handles are actor-scoped, contain no credentials and are not evidence of a bank transmission. The handle is durably saved before the delay after a dry validation pass. Known terminal results can be resolved and dismissed. A real storage error remains Result not confirmed; the original identity is checked/resumed, not automatically replaced with a new send. In this local demo no bank side effect can happen independently of the coherent saved outcome. Profile/purchase navigation does not retarget requests.

Successful initial sends save exact version/grant links, one demo bank reference, sequence-1 acknowledgement, stage, public event, outcome and scenario consumption together. Combined-action simulated failure saves the exact customer grant and a failed send, but no acknowledgement/reference. Query failure preserves Open/More information required and its Draft; success saves the response acknowledgement, Responded linkage and Under review together.

Material version edits make earlier authorisations inapplicable without erasing history. Notes do not enter packet fingerprints or advance commercial revisions. No-change/unavailable refreshes change refresh metadata and outcome only. Genuine stage-changing events and outbound acknowledgements advance one per-referral sequence. Correlation checks include referral, route, bank reference, submitted initial version, exact query/response and source sequence. Old identical events replay; conflicting IDs/sequences, gaps and invalid transitions reject.

## Disclosure and source preservation

Immutable public snapshots use accepted purchase values, or explicitly labelled saved indicative quotation context. Current catalogue, plan, contact, quote and collection changes do not refresh saved packages automatically. D06 exact submission version descriptors remain unchanged after replacement. Customer and bank content never include private Sales/reviewer/coordination notes. Finance's query reuse adds previously disclosed samples while retaining owner-selected references; it cannot enumerate a customer's unrelated D06 store.

Requested, sanctioned and cumulative bank-reported disbursement amounts are exact integer paise. Parsing uses BigInt intermediates and rejects fractions beyond two decimal places or unsafe values. The demo sanction/disbursement bounds are validation rules for this app, not bank lending policy. None of these amounts is a collection or settlement record.

## Migration and prerequisite repair

Storage identity remains `radiant-terra-demo:v1`. Missing D08 state adds only empty D08 records, stable named demo routes and default scenarios. Compatible existing records and unknown compatible root fields survive. Legacy Demo Bank A/B interest is not renamed, mapped, submitted or authorised. No old enquiry, purchase, receipt, accepted schedule, document case or historical summary is modified by migration.

A prerequisite repair tightened the older general catalogue projection: it now omits protected Documents data, collection/recovery evidence and D08 state in addition to Sales-private data. A regression test verifies the saved dataset is unchanged and those fields are unavailable through customer/inventory/marketing catalogue services. The browser-cleared-storage test was updated to compare a permitted projection with itself rather than requiring private store equality.

The My Purchase funding text now says Booking assistance / self-funded at booking. Later referrals are listed separately, avoiding a misleading universal “No loan requested” claim. Original assistance records and purchase snapshots are unchanged.

## Verification and limits

See `ACCEPTANCE-D08.md`, `verification/d08-check.txt` and `verification/d08-browser-check.md`. Baseline was 280 passing tests. The prerequisite regression adds one; D08 adds 30 focused tests, for 311 total. No new dependency, backend, polling worker, webhook, live bank interface, consent certification or legal validation is included. Production authentication, cross-device coordination and safe multi-tab serialisation are outside this browser demo.
