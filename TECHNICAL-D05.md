# Land Power — D05-R01 technical checkpoint

23 November 2026 IST. Client: Land Power (original client: Radiant). Developer: Inoficia. Internal project identifier: M_Inoficia_RL. Existing project/npm package: radiant-terra-demo.

Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Foundation and changes

D04-R01 was present and runnable; baseline `npm run check` passed all 177 tests, lint, TypeScript and build. No prerequisite blocker, dependency upgrade, backend, new framework or replacement scaffold was needed. Keep the existing lockfile and local ports (5183 dev, 4183 preview; strict, loopback-only). The shared brand keeps the separately approved Land Power identity and advances only the stage to D05.

New domain files: `financeTypes.ts` (small typed configuration/snapshot contracts), `finance.ts` (configuration mutations), `paymentPlans.ts` (selection, exact amount/date calculator, immutable acceptance and read-only evidence-derived status). New `financeStorage.ts` validates additive saved configuration, selections/schedules and optional existing payment evidence. `mockFinanceService.ts` reuses the established 850 ms runtime, context cancellation, latest-state read/commit, storage-before-success and best-effort Web Locks.

New UI: `FinanceWorkspace.tsx`, `PaymentSchedule.tsx`, `finance.css`. Existing App/Header/Demo Controls/navigation, BookingDialog, Account, SalesWorkspace and QuotationView are extended. No separate customer portal or booking wizard. Source-measurement quotation formatting was corrected to avoid appending an extra feet unit to already-labelled four-sided dimensions. Finance preview layout uses the existing modal, widened only for the two-column editor; mobile uses a single column and purchase cards.

## Saved model and migration

The outer dataset remains version 1 in **radiant-terra-demo:v1**. Finance is an additive, independently versioned section: staff identity, families, versions, venture defaults/revisions, next-action scenario and successful-operation ledger. Plan history extends the existing grouped 50-entry history, with actor/time/action/fields/default effects. Business snapshots and operation outcomes are not pruned by this bound.

Genuinely absent Finance configuration receives deterministic family/version/row IDs for the fictional 50/50, 30/60-day plan and current-venture defaults. Existing configuration—including retired or empty configuration—is validated/reused, never replaced by startup seeding. Unsupported/unreadable bytes remain in storage with a recoverable error. Existing D01-D04 records, private/public Sales events, source attribution, inventory/campaign edits and accepted amounts/references remain unchanged. Old purchase schedules and quote plan fields remain optional; absence is not manufactured acceptance. Shared/Superseded quotation business content is preserved. Genuine compatible accepted schedules are validated independently of current published templates and retained.

Migration tests construct representative D04 data with an inventory price edit, campaign pause/history, private follow-up, visit, shared quote and successful purchase, remove only D05 additions, then load twice. IDs, amounts, ownership, snapshots and business collections compare equal. Later manual Sales linkage does not attach a schedule to that old purchase. A separate fixture preserves genuine existing accepted schedules and optional recorded payment evidence.

## Configuration consistency

Finance-only mutations carry acting profile, reset generation, context epoch, stable request ID, expected family/version/default revisions and intended fields. After delay, the mutation rereads current storage, validates role/fields/lifecycle/rows/eligibility/default impacts and applies one synchronous coherent update. One Draft and one Active version per family are enforced at commit. Activating a revision retires the old Active version atomically; accepted/Shared snapshots are untouched. Default changes are checked against the post-operation Active choices and recheck only affected default revisions.

Successfully committed requests replay the original outcome before current lifecycle checks, while changed request contents conflict. A pending role switch away and back still cancels through the context epoch. Reset invalidates all old operations. Unchanged saves do nothing. Finance scenario failure is consumed only after all validation/default checks reach a valid persistence attempt; it changes no business configuration/history. Real storage failures produce no optimistic success; retry after a lost acknowledgement finds the committed outcome.

The UI preserves a stale/failed draft. Reload latest replaces the saved record/revisions and retains the old draft separately for comparison; Active/Retired remain read-only. Ordinary valid saves require no confirmation. Dirty navigation warns; preview inputs are not business data.

## Exact arithmetic and date contract

Pricing stays in the existing canonical inventory/offer service: six-decimal square-yard precision, integer paise, BigInt intermediate calculations and half-up commercial rounding. Finance never changes T (accepted sale price), B = min(T, 5,000,000 paise), or R = T − B.

Percentages are integer basis points (10,000 = 100%). Activated rows: 1–12, unique stable IDs/order, non-empty names ≤80 characters, each percentage 1–10,000 basis points, exact 10,000 sum. Plan name ≤100; description ≤500. Offsets: integer 0–365,000, strictly increasing in saved order, with generated due dates restricted to representable years 0001–9999. Drafts can omit eligibility/rows/name-per-row/percentage/offset but must have a plan name and reject invalid supplied values. Monetary preview input accepts at most two decimals within safe integer paise and a representable T/B/R context.

Largest-remainder allocation uses BigInt for R×basisPoints, floors to paise, sorts fractional remainders descending, breaks ties by saved row order, and adds the residual paise. Returned safe integers sum exactly to R. R=0 gives no rows. R>0 can have zero rows, retained as No amount due with no payment evidence or due status.

Dates derive from the single successful confirmation timestamp converted to Asia/Kolkata business date. Date-only UTC calendar arithmetic adds offsets without browser timezone drift. Before commit, a changed IST date causes refreshed terms and explicit confirmation. Accepted timestamp, business date, timezone, due dates and rounding marker `largest-remainder-paise-v1` are saved. Successful retry always returns the original schedule. Read-only customer timing refreshes on purchase load, focus/visibility and date rollover; no reminder/scheduler or business mutation is introduced.

## Quote and booking protection

Explicit plan-selection states are selected exact version/public terms, zero balance, no eligible plan, or unselected/legacy requiring review. A missing ID alone never establishes a reviewed no-plan condition. The shared calculator is used for preview, Sales Drafts, booking and acceptance. A valid quoted exact version is carried into booking before considering a default; invalid carried choices require review. Default/global/Draft changes alone do not invalidate a still-valid selection.

Share validates the selected version/eligibility/material terms and current commercial quote, including newly available plans after a reviewed no-plan state. Historical Shared documents show separate current-status notices and keep their saved rows and relative offsets. A replacement Draft is needed to add/change plan terms in a shared document. Only owning customers can read/print published revisions under existing parent-child checks.

Booking validates plan, price, date, customer, reset, allocation and optional enquiry/quotation relationships before consuming the payment scenario. It saves the deep-copied accepted schedule or explicit no-schedule result together with the existing payment, receipt, events, inventory allocation and optional Sales conversion. It does not use a second Sales or Finance failure step. Committed replay verifies original identity/payload/reset context before returning the old purchase, before today's plan/date checks. Schedule comparisons are independent of object key order.

## Payment evidence and projections

The D01 successful attempt/payment event establishes the original deposit. Optional pre-existing `paymentEvidence` can supply recorded successful additional payments and explicit row allocations; D05 has no write or collection UI/service for these. Evidence checks booking/customer/payment/row relationships, uniqueness and positive safe amounts; allocations cannot use the deposit, exceed a payment or a row, or imply overpayment. Errors are reported, never silently capped. Purchase paid/outstanding derives from recorded payments, while row paid derives only from allocations. Thus an unallocated recorded payment does not invent row settlement.

Customer schedule services check active customer ownership and parent booking linkage and return an explicit safe view. No Finance Draft/configuration history or Sales notes are returned. Current plan choices expose only eligible Active versions. Finance reads contain plan configuration, small venture labels and plan history, not a customer ledger. Historical accepted snapshots can retain retired terms without exposing the retired configuration store.

## Boundaries

Single-browser localStorage and simulated roles remain neither production authentication nor a security boundary. No cross-device coordination or production-safe multi-tab transaction guarantees. No real financial, banking, calendar, identity, messaging, government or advertising integration. No instalment collection, allocation writes, amendments, fees, interest, EMIs, refunds, reminders or D06 work.

No Git repository was present. **D05-R01** is identified by the packaged source/build/tests/docs archive and adjacent SHA-256. Actual checks and limitations: ACCEPTANCE-D05.md; browser evidence: verification/d05-browser-check.md.
