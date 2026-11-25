# D07-R01 technical checkpoint — Land Power

24 November 2026 IST. Client: Land Power; original client/project context Radiant / Radiant Terra. Developer: Inoficia. Internal project **M_Inoficia_RL**. Package **radiant-terra-demo**. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Foundation and changes

The actual D06-R01 React/TypeScript/Vite application was extended. No Git repository or applicable AGENTS.md was present; **D07-R01** is a named source/archive checkpoint, not a Git commit. Dependencies, lockfile, commands and `radiant-terra-demo:v1` storage identity are retained. Dedicated dev port 5183 and preview port 4183 remain; the Msol service on 5173 was untouched.

Baseline inspection and the original failing run are retained in D07-BASELINE.md and verification/d07-baseline-*. The only prerequisite repair was a marketing replay test that mixed a wall-clock plan preview with a fixed 23 November service clock. The preview now uses that clock, and the test asserts the initial booking actually committed. Production date checks were preserved. During D07 UI verification, loading wording was separated for preview/outcome lookup/commit and the explicit Next amount due summary was retained. The obsolete duplicate purchase-schedule renderer was removed; quotation/booking PlanSummary and PlanChoice remain.

## Implementation map

| Area | Source |
| --- | --- |
| D07 contracts | src/domain/collectionTypes.ts |
| Single financial/eligibility projection and exact operations | src/domain/collections.ts |
| Additive envelope migration | src/persistence/collectionStorage.ts, demoStorage.ts |
| Context-bound asynchronous services | src/services/mockCollectionService.ts |
| Customer confirmation/recovery, Finance list/detail, saved receipt | src/components/Collections.tsx, collections.css |
| Integration | App.tsx, Account.tsx, FinanceWorkspace.tsx, DemoControls.tsx, Receipt.tsx, useRoute.ts |
| D05 read reuse | mockFinanceService.ts delegates purchase schedule reads to the D07 projection |
| Focused verification | tests/collections.test.ts (28 cases) |

The optional `collections` envelope has its own version 1. Absence adds empty attempts/payments/allocations/receipts/events/recovery, empty financial revisions and Success scenario. Existing compatible fields are preserved. Unsupported envelopes retain original storage bytes and surface a recovery error. Existing legacy schema validation still refuses malformed essential booking/schedule data rather than guessing a repair. D07 relational evidence errors are surfaced through the financial projection and block payment.

## Financial evidence

`collectionProjection` validates confirmed-booking/successful-deposit evidence and the accepted schedule, then validates terminal attempts, transactions, one allocation/receipt/event per D07 transaction, owner/booking/schedule/row relationships, amounts, dates and accepted receipt context. It merges compatible legacy payment evidence into the existing D05 `purchaseSchedule` calculator. It does not recalculate a sale or schedule from current catalogue, offers or plans. Accepted T/B/R and row amounts remain immutable. BigInt is used for exact attribution checks; stored amounts and resulting sums must be representable safe integer paise.

All screens/eligibility use that projection. Collected = deposit + allocated successful instalments; outstanding = accepted sale minus collected. A zero row has No amount due, not Paid. A genuine legacy missing schedule is unconfigured, with due totals unknown. Inconsistent evidence is retained and returns no confident aggregate. Duplicate/orphan evidence that cannot be safely scoped can conservatively block the financial view until reviewed. No balancing transactions or silent repairs are made.

Legacy D05 evidence lacks the D07 receipt/attempt model; compatible valid allocation evidence is retained and labelled Earlier recorded collection, with receipt not captured. No historical receipt is manufactured. Every newly created D07 successful payment has the full evidence set.

## Mutation order and recovery

1. Capture exact business intent: request ID, operation, reset generation, owning customer, booking, accepted schedule identity, row, full residual, INR, accepted financial key and collection revision. Invocation context adds the current profile-switch epoch separately.
2. Persist a small same-dataset recovery handle before the mock delay. It has no credentials, payment or allocation meaning. One unresolved handle per purchase blocks a fresh identity. Existing exact successful/failed outcomes do not create another handle.
3. After the existing 850 ms delay, reread storage through DemoStore and check actor, ownership, parent relationships, epoch and reset. An away-and-back switch invalidates the old invocation.
4. Check exact authorised terminal replay before current next-row/revision conditions. Validate the original durable evidence before returning success; changed request contents conflict. Reauthorised recovery retains the business intent but captures a fresh invocation epoch.
5. For a new operation, validate accepted evidence and the current earliest residual; require exact reviewed target/amount/relevant context. Unrelated global revisions, checklist/campaign changes, plan retirement and IST timing-only changes do not invalidate it.
6. Build one next dataset. Success adds terminal attempt, transaction, allocation, receipt, controlled public event, financial revision and consumed scenario. Failure adds only a terminal Failed outcome and consumed scenario. Final checks and write have no intervening await.
7. DemoStore persists before publishing in-memory state. A write exception is uncertain, not definitive Failure. The original recovery identity is checked after reload; a write-that-committed-but-lost-ack test verifies this path. Current balances reload after historical replay.

Same-ID concurrent calls replay one result. Different identities cannot both collect a row; recovery gating and commit-time residual checks reject the loser, never retargeting it. Failed attempts do not advance financial revision or change the reviewed amount. Best-effort Web Locks reuse the existing app mechanism; no production multi-tab/cross-device serialisation is claimed.

## Access and snapshots

Customer-only mutation authority is resolved through the confirmed purchase, not a supplied customer field. Finance has collection/receipt reads only. Other staff have neither. Direct record reads validate the supplied purchase/schedule/row and child membership. Safe response objects omit internal Sales/Documentation fields, global scenarios and raw recovery payloads. Recovery uses its own explicit owner-only endpoint. Receipt print access uses the same authorised snapshot service. Original booking receipt access remains owner/Finance gated.

New receipt format 1 stores all rendered commercial content, labels, brand/descriptor/credit, timestamp, accepted row/date and historical balance immediately after payment. No current balances are joined into its body. D01 booking receipt sources, D04 quotations, D05 accepted schedules, D06 publications/acknowledgements, plot allocation and loan/registration/document states are not changed by collection.

## Environment and boundaries

Node 24.18.0, npm 11.16.0; 280 tests pass with lint/TypeScript/build. Browser review used isolated **127.0.0.1:5183**, not the user's localhost saved origin. It created one real demo booking and two simulated instalments plus one failed attempt through UI actions. Those QA records remain only at the isolated origin; no fake seed collection was added. Temporary tabs and mobile viewport overrides were closed/reset.

Actual printer/PDF output was not exercised. Foreign-timezone browser settings were not changed; controlled ISO/IST tests verify boundaries without a scheduler. No production security, reconciliation, bank API, legal validation, deployment or D08 work was attempted. Local storage has finite capacity; all business evidence is intentionally retained rather than pruned to an audit limit. Storage failure is recoverable and blocks new payment until outcome can be established.
