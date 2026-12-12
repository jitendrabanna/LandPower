# Reference notifications and bank assistance — activation handover

12 December 2026. I2-13 application workflow is implemented. The user selected **no provider contract yet; keep live sends disabled**. This document describes a later engineering/operations handover, not permission to activate anything now.

## Current boundary

- Runtime `runtimeOutboundAdapters()` returns an empty registry. Neither the application nor a missing configuration can choose Twilio, HDFC or a local fixture automatically.
- Existing Twilio **Verify** code handles account verification. It does not establish a transactional reference-SMS sender, template approval or delivery-report contract.
- The saved preferred-bank name is HDFC Bank. It is not proof of a partnership, eligible loan product or supported API.
- The app does not start a worker. `server/run-outbound.ts` requires `OUTBOUND_WORKER_ENABLED=yes` **and** an explicitly configured adapter. The flag alone cannot enable sends with this code.
- Migration 12 adds private authorisation/outbound/manual-evidence tables. It contains no backfill. Old request notification JSON and legacy simulated bank referrals are not turned into dispatch jobs.
- Final booking stays unavailable, following the user's prior clarification. Notifications, bank acknowledgement and manual bank outcomes cannot change payment, allocation, registration or closure.

## Inputs required before provider implementation

| Area | Required actual input |
| --- | --- |
| SMS | Selected provider/account and environment; documented API/SDK; sender/entity/template identifiers; permitted EN/TE/HI/OR versions; recipient verification and international-number rules; encoding/length/segment limits; retry guidance; idempotency and status-lookup guarantees; authenticated delivery reports |
| Bank | Executed partner contract; allowed product, eligible ventures/plots and roles; necessary customer fields and document types; required private financial facts; authentication/certificates; destination allowlist; environment/account identifiers; submission/upload/finalisation stages; actual external-reference field, response semantics, lookup/callback/correction/withdrawal support |
| Operations | Secret/certificate injection mechanism; exact external callback URL and proxy handling; isolated test recipients; account ownership; scheduling and stop control; monitoring, incident and evidence-retention process |
| Each request | Current owning-customer grant for bank/purpose/contact/plot/exact original versions; active permitted staff; open valid request; safe available source files; actual contract prerequisites |

These are not configuration values to guess. Actual network adapters, provider-specific field mapping, signatures, destinations, SDK calls and genuine sandbox verification remain to be implemented from the chosen contracts. Provider-specific multi-stage progress/resumption, lending decisions, automated withdrawal and temporary original-document fetch URLs are not implemented. The current adapter contract supports one logical dispatch and optional documented reconciliation; do not hide several non-idempotent stages inside a blind retry. Add persistent stage receipts/checkpoints when the real contract requires them.

## Adapter implementation rules

Implement `OutboundAdapter` in server code, then deliberately register the concrete adapter in `runtimeOutboundAdapters`. No provider destinations or credential editors are accepted from the browser.

- Bind kind, provider ID, environment and provider account immutably to each operation. Moving an operation to another account/provider is not a retry.
- `check` is local validation only. It must verify actual required facts and document rules without transmitting data. Missing facts hold the operation. No fabricated zero values, universal Aadhaar/PAN requirement or assumption of loan eligibility.
- `send` receives the stable operation ID, canonical enquiry reference, frozen private payload and exact original bytes. Implement only the contract's permitted authenticated transfer. Never substitute the website display copy. Use an allowlisted endpoint, bounded requests, abort handling and safe redirect policy.
- Return `retryable` only when evidence proves no acceptance and the contract permits retry. A timeout/connection failure after possible acceptance is `uncertain`, not a definite failure. Respect `AbortSignal`; a late response after the application timeout requires reconciliation.
- A send response can establish only `accepted` or bank `acknowledged`. It cannot establish SMS delivery. SMS delivery comes from an authenticated report or documented lookup.
- `verifyCallback` must verify the real provider's signature/authentication using the correct raw body and canonical externally configured URL, including actual proxy requirements, and verify account/environment. The local fixture HMAC is **not** a real provider signature algorithm.
- `reduce` is a pure contract-specific transition function. It must handle documented ordering, duplicate polling and legitimate correction/reversal semantics. Never assume every provider has a simple numeric state order.
- Parse raw provider terms/errors privately and return only controlled safe states/references. Current external states cover acceptance, SMS delivery, bank acknowledgement and definite failure. Extend decision mappings only when the actual bank contract supplies their meaning; reviewed manual outcomes remain separately attributed.
- `reconcile` must use documented operation correlation/provider identity. It must not resend. If lookup is unsupported or cannot establish the result, leave Confirmation pending.
- Source bytes, unapproved filenames, private notes, terms, tokens and raw payloads never enter browser responses, public URLs, ordinary logs or screenshots. No general original-download route exists.

## Durable behavior and controls

Initial I2-10 customer plot requests save the canonical enquiry, a frozen reference-SMS intent, operation ledger and audit in one transaction. Rollback produces no job. The saved reference is immediately retrievable even when notification delivery cannot run. No new guest/site-visit/refresh trigger was added.

The intent freezes recipient/contact version, language, template version, provider-template binding and amount-free event text. A missing approved language variant is held, never silently replaced with another language. Contact changes hold the old operation; they do not redirect it. The current interface deliberately offers no arbitrary recipient replacement.

Workers use database leases and row claims. They recheck account/access revision, customer/request ownership, open state, verified contact or bank grant, material snapshot, source versions and template binding before committing the dispatch marker. Network calls occur after that transaction. Revocation before the marker stops unsent work. After the marker it cannot promise retraction, even if a process crashes before its eventual socket write; such work remains conservatively uncertain.

- Pre-dispatch claim lease: 2 minutes. Expired checking work is revalidated.
- Dispatch lease: 2 minutes. Expired dispatching becomes Confirmation pending, never automatically queued again.
- Local preparation and sending share a 30-second abort budget; each reconciliation has a separate 30-second budget. Adapters must honour cancellation. Source-file validation retains I2-11 limits.
- Known non-acceptance retries: at most 3 dispatch attempts. Backoff is clamped to 30–3600 seconds; provider guidance must fit the actual contract.
- Optional background reconciliation: at most 10 lookups, normally 5 minutes apart after the first scheduled lookup. No lookup is triggered by page rendering.
- Unsent queued work older than 24 hours is held for operator review. This is a stale-job guard, not an enquiry-closing deadline.
- One unresolved bank submission per enquiry. Bank duplicate clicks/retries return the original authorised operation result. A new payload cannot reuse an old key.
- Explicit reference-SMS release/resend requires current Sales change permission and verified unchanged saved recipient. Same-key retries remain one operation; each prior operation has at most one replacement. Maximum 4 SMS operations for a reference in a day; normal mutation rate controls also apply. Unknown outcomes cannot be resent.
- Authenticated early reports are stored privately before acknowledgement, then matched only by provider/account/environment/actual provider ID. Event IDs deduplicate concurrently. Event and receive times remain separate.

## Manual bank evidence

Reuse [the off-site source review process](REQUEST_REVIEW.md). Do not type private correspondence, references or financial terms into the website.

1. Capture the actual source note privately and publish a reviewed amount-free representation through I2-11. Use its **current publication ID** as the evidence reference.
2. On a trusted operator host, prepare an absolute private JSON file outside the application and web-served directories. Limit its filesystem access to authorised operators. Supply these fields:

`operationId` (new UUID), `reference` (existing ENQ), `noteId` (current approved publication UUID), `outcome`, `channel`, `occurredAt` (actual past ISO timestamp), `privateReference` (genuinely issued value or null), `displayReference` (same reviewed neutral value or null), `attestation` = `actual-bank-event-reviewed-amount-free`.

Allowed outcomes: `prepared`, `contacted`, `submitted`, `acknowledged`, `information`, `declined`, `approved`, `withdrawal`. Channels: Telephone, In person, External correspondence. An approved display reference is constrained to neutral letters/numbers/slashes/hyphens and still needs actual human review. A regex is not proof that text is non-financial.

3. Set `REVIEW_LOGIN` / `REVIEW_PASSWORD` in the process environment for the intended active Sales/admin account, with Sales and bank-loans change permission. Keep credentials out of command arguments, manifests and logs. Run:

`node --env-file=INTENDED_PRIVATE_ENV server/bank-evidence-review.ts ABSOLUTE_PRIVATE_MANIFEST`

4. In the same enquiry's Bank assistance panel, choose **Record manual update**, select that reviewed evidence and save. The website cannot invent an outcome/reference, publish source notes or change API delivery status.

A manual submission requires current customer authorisation that predates the actual event, a valid open request and no unresolved API submission or previous manual submission. A later reviewed follow-up may document what the bank actually reported about a known or uncertain transmission; it stays a separate Sales-reported record and does **not** resolve the API state or permit another blind submission. Prepared/contacted never becomes submitted automatically. Withdrawal requested never claims bank withdrawal completed. Corrections should preserve previous evidence/history through the existing review process.

## Later safe activation sequence

1. Keep the worker disabled while implementing and reviewing the selected contracts. Apply additive migrations only through the authorised deployment process. Keep development, test, UAT and production databases/provider accounts/callback origins distinct.
2. Exercise genuine provider sandbox scenarios with authorised test contacts and documents, including all required languages, ambiguous acceptance, early callbacks, status corrections and any multi-stage resume. Local fixtures are not compatibility evidence.
3. Inspect pending work privately before activation. Do not backfill historical notifications or import local fixture operations. An unconfigured/held intent does not automatically become queued when configuration appears. Release only individually reviewed permitted new SMS work; bank submissions require their current explicit review and grant.
4. Confirm callback authenticity/correlation, secret injection, permission checks, required private data and operator readiness. Then deliberately register the contracted adapter and enable the worker only in the intended environment under the existing process supervisor/scheduler. Run the bounded command `node --env-file=INTENDED_PRIVATE_ENV server/run-outbound.ts`; it handles at most 10 dispatches and 10 lookups per invocation.
5. Monitor safe counts, states, job age and failures. Stop scheduling first to pause new claims; do not rewrite uncertain jobs as failed or switch providers. Already committed dispatches may complete. Continue legitimate authenticated status collection where configured.
6. Resolve uncertainty through the contract's lookup/support process. Preserve private evidence and existing IDs. No browser force-delivered/force-approved/reset button exists. Unsupported external reconciliation remains an explicit operational dependency.

No deployment, worker scheduling, production credentials, real SMS, bank transfer, service account or partnership was created by I2-13.
