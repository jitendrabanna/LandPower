# D04 technical checkpoint — Land Power

Client: Land Power (original client: Radiant). Developer: Inoficia. Internal project identifier: M_Inoficia_RL. Descriptor: Real Estate & Constructions. Tagline: Your next chapter starts here.

Designed & developed by Inoficia.

## Revision

D04-R01, 23 November 2026 IST. No Git repository is present; the release ZIP and SHA-256 identify the exact checkpoint. Package/storage identifiers remain radiant-terra-demo / radiant-terra-demo:v1. Node 24.18.0, npm 11.16.0, existing React/TypeScript/Vite dependencies and lockfile. No backend or added dependency.

## Extension points

- domain/salesTypes.ts: additive SalesState, immutable enquiry ownership/context, messages/public events/private notes/task history, visits, quotation snapshots and operation outcomes.
- domain/sales.ts: typed reducer, allowed-field and role checks, duplicate detection, lifecycle and latest-parent revision checks, canonical quote generation, publication, eligibility and atomic conversion. Explicit public projections and current-term comparisons.
- domain/salesTime.ts: IST entry converted explicitly with +05:30; UTC ISO storage; Asia/Kolkata display and date-only business date. No local browser Date interpretation.
- persistence/salesStorage.ts: repeated additive migration and structural/relational validation. Existing purchase and attempt readers preserve optional sales links. Missing Sales collections on a linked D04 dataset are rejected rather than silently downgraded.
- services/mockSalesService.ts: consistent 850 ms asynchronous reads/mutations, abort on role/profile/reset, latest-state read then synchronous check/write. Browser storage persistence precedes UI success. Inventory/marketing/bootstrap service reads exclude private Sales business data.
- domain/booking.ts and attempts.ts: optional enquiry/quotation context in request identity. Existing committed request replay is before today's commercial/context checks; a fresh attempt validates enquiry and current Shared version before consuming payment. Conversion is inside the same aggregate update as payment/receipt/events/allocation. A subsequent manual link does not alter the original direct request ledger.
- components/SalesWorkspace.tsx: compact list/search/progress and one detail drawer, read-only converted restrictions, visit management, Draft/current quote comparison, explicit links, recent history and draft retention.
- components/EnquiryCapture.tsx, MyEnquiries.tsx, QuotationView.tsx, SalesCommon.tsx: prefilled capture, safe customer responses, saved-snapshot print rendering, accessible dialogs/guards and stable retry identity.
- App.tsx, Header.tsx, DemoControls.tsx, useRoute.ts: Sales role, account tab, guarded customer context restoration and fourth independent failure scenario. Existing D01-D03 flows retained.
- sales.css: responsive cards, detail drawer, keyboard focus and print layout.

## Necessary integration repairs

The baseline had no failing prerequisite checks. D04 extends booking allocation checks to explicitly use the canonical allocation predicate, carries link context in accepted request identity/readers, and prevents existing Inventory/Marketing read responses from acquiring private Sales records. River Oaks quotation snapshots retain measurement/plan structure required by the existing saved-plot validator while excluding source buyer/document data. Date fields use input events reliably in the supported browser. In-app accessible confirmations replace native confirm prompts for dirty edits and enquiry closure.

## Preserved invariants

Money is integer paise; area precision and half-up rounding remain in the existing pricing service. No parallel discount route. Unknown acquisition source remains null. Accepted quotation/booking terms and ownership are snapshots. Shared versions are immutable except lifecycle/publication relationship metadata. One current Shared and one Draft per enquiry, one Planned visit, one verified purchase per enquiry and one enquiry per purchase. Successful replay precedes state transitions. Parent enquiry and child revisions are checked together. Failure scenarios apply only after full validation; customer-linked booking uses only payment scenario.

History limit is 50 for general grouped events; business history and operation outcomes are not pruned. Reset replaces generation and aborts old operations. Single-instance synchronous check/commit plus optional Web Locks is not production isolation. localStorage can be inspected/modified by the browser user; role checks are demonstration logic, not authentication or a security boundary.

## Validation

Baseline: 140 tests, lint, TypeScript and build passed before D04 (D04-BASELINE.md). Final command output and coverage are in ACCEPTANCE-D04.md and verification/d04-check.txt. No physical printer/PDF export, external integration, foreign-timezone browser emulation, production deployment or D05 work was performed.
