# D10 — implementation progress

## Specification received

Sections 1–15 have been received and implemented. Section 14 contains the 42 acceptance checks. Section 15 defines the nine-step walkthrough and final handoff. Current results and remaining limitations are authoritative in HANDOFF.md and ACCEPTANCE-D10.md; the sections below retain the original requirement notes.

The foundation baseline is recorded in [D10-BASELINE.md](D10-BASELINE.md): 464 tests, lint, type checking and build passed. D10 adds 34 focused tests, giving 498 passing tests in the current full check. Source, UI, migration, failure/recovery and preservation are implemented; browser review uses only fictional normal-service actions on the existing local demo.

## Section 2 scope and responsibilities

- Add Customer Support inside Workspace, with Requests, Project Updates and Categories. My Purchase gains Support & Updates and remains accessible after payment, registration and handover.
- Customers create requests only for their own legitimate confirmed purchases. Public conversations, explicit resolutions, customer closure/reopening and linked follow-up requests must follow the upcoming lifecycle rules.
- Support staff handle requests, private notes, category configuration and fictional venture-update publication. Staff cannot impersonate the customer to create, close or reopen a request.
- Categories support Active/Inactive states while requests retain their historical category labels. Venture updates are versioned and scoped to the relevant venture.
- Other departments retain existing rights; a request's subject does not grant them Support mutation permissions. Private staff notes remain separate from customer-visible content.
- Reuse the existing prepared-profile selector, saved-state identity, async services, current components and persistence conventions. No separate portal, ticketing service or authentication system.
- Keep live communications, attachments/uploads, refunds/cancellation/plot release, legal/identity/signature processing, project scheduling/completion certification, reminders/automatic closure, SLA/priority/routing/assignment engines, broad administration and deployment outside D10.

The explicit approved **Land Power / Real Estate & Constructions** branding remains authoritative over the repeated Radiant Terra template text. Use the shared brand configuration for the eventual Customer Support view title. Retain **Your next chapter starts here.**, **Designed & developed by Inoficia.**, developer Inoficia, original Radiant/Radiant Terra project context, internal **M_Inoficia_RL**, package **radiant-terra-demo** and storage key **radiant-terra-demo:v1**.

## Section 3 screens and automatic loading

- Selecting Customer Support Team (Demo) opens Customer Support directly. Requests use one compact list and detail panel/page. List reference, customer, accepted venture/plot, original category label, status and last public activity. Search and status/category/venture filters use stable category IDs; retain inactive categories with requests and historical row labels.
- The request detail has a read-only accepted purchase header, public conversation, next permitted action and separate private notes. Load contextual summaries only through the selected request and only as Section 9 permits. Do not return generic source objects or expose technical outcomes/scenario controls in forms.
- Default the composer to a clearly labelled public reply. Use named Ask customer and Resolve actions; do not use a generic status selector.
- Categories use a small list/form with name, short description and Active/Inactive state.
- Project Updates reuse venture selection and list/detail patterns, with draft, preview, publish, correction and discard actions. Preview prominently identifies venture and audience and explains that shared venture information is distinct from purchase-specific support questions.
- My Purchase gains Support & Updates: owned requests plus the selected venture's permitted published feed. New request preselects the purchase and accepted customer/property context; ask only for an active category, short subject and description. A linked follow-up shows the prior reference. Success opens the saved request and reference.
- Resolved shows its resolution with Close request and Reopen request. Closed is read-only with Create follow-up request. Sections 6–7 define the transitions and resolution-cycle validation; do not invent other transitions.
- Retain request/update access after handover and acknowledgement. Existing document/payment/bank/registration links keep their own access checks.
- Preserve safe unsent text on errors/conflicts. Context navigation offers explicit save/discard where applicable; never silently post or publish. Invalidate obsolete work on customer/request/venture/profile changes, including leaving and returning to the same context; prevent protected data flashes.
- Reuse compact responsive panels, labelled controls, keyboard/focus support, text status labels and one clear primary action. Distinguish loading, empty, unavailable, validation, conflict and simulated failure states.
- Display actual event instants in IST / Asia/Kolkata. Update target dates are separately labelled calendar dates, not event timestamps.

## Section 4 request-category configuration

- Seed Documents, Payments, Bank & Loans, Registration & Handover, Project Updates and General once, with stable IDs. They classify support only; they grant no source-department access and do not route work. Preserve later configuration rather than reseeding on load.
- Category fields: immutable ID, optimistic revision, required trimmed name of 1–60 characters, optional public description up to 240 characters, Active/Inactive, actual creation/change timestamps, staff actor and internal change history.
- Only Support can create, rename, edit descriptions or activate/deactivate categories. Reject duplicate names across both Active and Inactive categories after whitespace normalisation and case-insensitive comparison. No hard deletion.
- New customer requests require a currently Active category and its explicitly reviewed revision. Recheck both at the successful creation commit; a changed revision or inactivation requires reviewing the current choice while retaining subject/description. Never substitute silently.
- Save the exact category ID, revision, name and description snapshot with the successful request. Later rename/inactivation does not rewrite historical labels, hide or close requests, or block conversations, resolution or closure.
- Reopening an existing request does not apply new-request category activity checks. A linked follow-up is a new request and does require a current Active category; prefill only a valid current choice, otherwise require selection.
- All-inactive and unavailable-catalogue states explicitly prevent new request selection without inventing a fallback. Existing requests remain usable.
- No recategorisation, deletion, category-derived permissions, priorities or SLA configuration.

Focused implementation checks will cover whitespace/case duplicates including inactive names, field boundaries and wrong-role mutation rejection; stale/inactive selection rejection with retained text; immutable accepted category snapshots; reopen versus follow-up eligibility; empty/unavailable catalogue handling; and repeatable one-time seeding. Integrate these with the forthcoming D10 mutation/failure contracts rather than introducing a separate persistence mechanism.

## Section 5 request identity, records and follow-ups

- Keep the support business-record ID distinct from the idempotent operation ID. A purchase can have many genuine requests with stable IDs and fictional `DEMO-SUP-…` references. Deduplicate exact operations, not matching subjects/descriptions; similar issues may legitimately be submitted separately.
- Creation requires an existing legitimate confirmed purchase with valid immutable booking/owner/venture/plot links. Enquiries, quotations, failed/unconfirmed bookings and seeded Booked plots without booking evidence do not qualify. Reads create no requests, messages or history.
- Availability is independent of document readiness, total outstanding balance, bank decisions, registration, handover and acknowledgement. Ancillary pending/unavailable context must not block a valid owned request. Invalid purchase identity/ownership remains a blocker and cannot be repaired by inventing links.
- Freeze the accepted purchase display context, booking/customer/venture/plot links and category ID/revision/name/description at successful submission. Subject is trimmed and required, 1–120 characters. Initial description is required, nonblank and 1–1,500 characters; store it once as the initial public message or one consistently referenced record.
- Keep owner, property, booking, category, subject and initial description fixed. Subsequent permitted messages supply corrections/additional information; no post-submission editing workflow.
- Store actual creation time/actor, current status, public revision, last public activity, optional related Closed request, current resolution pointer and stable closure relationship.
- Public messages are append-only, with their own IDs, request links, actual actor/role/time, kind and plain-text body. Private notes are separate append-only staff records. Preserve immutable resolutions, close/reopen history, customer-safe lifecycle events and private operation outcomes separately.
- Only the owner explicitly creates a linked follow-up. At commit and on direct reads, validate the prior request is Closed, has the same owner and belongs to the exact same confirmed booking. Another purchase owned by that customer is insufficient.
- A follow-up is a separate New request. Prefill purchase and prior reference only; do not copy private notes or the former conversation. Multiple genuine follow-ups are allowed. Derive authorised related-request lists from child links without modifying the Closed parent's public history merely to add backlinks.

Focused checks will distinguish same-operation replay from genuinely separate submissions with identical text; enforce immutable submitted fields and exact same-booking follow-up relationships; verify no parent history changes; and prove support remains available with pending/unavailable ancillary data and after handover.

## Section 6 explicit actions and transitions

| Action | Actor | Allowed starting state | Atomic public effect |
| --- | --- | --- | --- |
| Submit request | Owner | New business record | New request and initial public message |
| Start work | Support | New | In progress and controlled event |
| Send public reply | Support | New / In progress / Awaiting customer | New becomes In progress; otherwise unchanged; append reply |
| Ask customer | Support | New / In progress | Awaiting customer and required public question |
| Send public reply | Owner | New / In progress / Awaiting customer | Awaiting customer becomes In progress; otherwise unchanged; append reply |
| Resolve request | Support | New / In progress / Awaiting customer | Resolved and required immutable public resolution |
| Close request | Owner | Resolved | Closed linked to the exact current resolution and controlled event |
| Reopen request | Owner | Resolved | In progress and required public reason/message |
| Create follow-up | Owner | Prior request Closed | Separate New request; Closed parent unchanged |

- Awaiting customer is optional. A first staff reply, question or resolution performs its defined transition without a preliminary Start work step. Label the combined action clearly, including Reply & start work from New.
- Reply, question, resolution and reopening reason require nonblank plain text up to 1,500 characters. Start work and customer closure use concise controlled event text.
- Ordinary replies never resolve or close. A staff reply while Awaiting customer leaves that state unchanged; an owner reply resumes In progress in the same commit.
- Private notes never change lifecycle or replace required public text. At Resolved, ordinary replies are unavailable to both actors; only the owner explicitly closes or reopens. Staff cannot act for the owner or assert customer satisfaction.
- Closed is terminal and fully read-only, including private-note additions, public replies, category/subject edits and status changes. A new issue uses a separate request.
- Source changes, elapsed time, reads, project updates and handover acknowledgement do not change support status. No deletion, cancellation, bulk actions, arbitrary state overwrite or automatic closure.
- Save required message/resolution/closure links, state, customer event, revision and operation outcome coherently. Failure must leave no question, resolution, reopening message or closure partially committed.

Focused lifecycle checks will cover every allowed action/state/actor combination and reject the others; direct first-staff actions; the two different Awaiting customer reply effects; exact-resolution closure; private-note isolation; Closed immutability; and failure/replay without partial messages, events or transitions. Apply the forthcoming operation/failure contract without changing these business transitions.

## Section 7 conversation, resolution cycles and history

- Public messages are append-only; corrections use subsequent permitted entries. Customer timelines contain only owned public entries and controlled lifecycle events. Combine a message with its resulting transition where practical; do not render a resolution/question twice merely because multiple records reference it.
- Derive actor/role from the active authorised demo context and timestamps from the application/test clock. Reject caller-supplied author/role/time. Public messages/transitions alone determine last public activity.
- Support may append private notes up to 1,500 characters in every non-Closed state, including Resolved. Notes, private audits and recovery metadata stay outside customer DTOs and timeline builders.
- Private-note appends do not change public status, public revision/head, last public activity or customer sort order. They do not invalidate an otherwise current owner Close/Reopen confirmation. Merge into the latest dataset using separate append handling and recheck non-Closed state at commit.
- Resolve creates a new immutable resolution ID with request, staff actor, actual time and the reviewed public revision/conversation. Set the current pointer and Resolved state atomically.
- Close/Reopen require the exact current resolution ID and public revision reviewed by the owner. Reopen retains that resolution, records its reference and public reason, clears the current-resolution pointer and resumes In progress. A later Resolve creates a new immutable cycle.
- Close creates an immutable closure record referencing the exact resolution and owner; preserve that resolution in the Closed request. Competing Close/Reopen cannot both apply, and an old confirmation cannot close a later cycle.
- A staff resolution records a support response, not proof that a source payment, document, bank decision, registration or project milestone changed.
- New public mutations require the relevant expected public revision/head. Newly arrived public content conflicts with pending resolution/status actions; preserve entered text and require latest-conversation review. Concurrent replies cannot overwrite each other. Conservative stale rejection is acceptable; reviewed retry uses the new state. A stale reply cannot post into Resolved/Closed or implicitly reopen.
- Display actual instants in IST and preserve causal ordering with stable sequence/order IDs. Equal timestamps are valid. Reject a new event preceding a relevant prerequisite without backdating or clamping. Replay preserves original timestamps.
- Reads, prints and opening a conversation create no Seen, acknowledgement, SLA or completion events.

Focused checks will cover private-note independence from Close/Reopen; note-versus-Close ordering; stale resolution/reply rejection with retained text; competing Close/Reopen; multiple immutable resolution cycles; one readable public entry per message/action; authoritative actor/time; equal-time ordering and backwards-time rejection; and historical replay without timestamp or lifecycle changes.

## Section 8 venture project updates and corrections

- A venture may have multiple distinct update families. Each family has a stable ID, fixed existing venture ID, actual creator/time and family revision; at most one current Draft and one current Published version. Versions have stable IDs/numbers, content, state and actual actor/time. States are Draft, Published, Superseded and internal Discarded for explicitly discarded unpublished work.
- Draft fields: required title of 1–120 characters, required nonblank plain-text body up to 1,500 characters, optional valid `YYYY-MM-DD` calendar target date, and a public correction reason up to 240 characters required when publishing a correction.
- Only Support creates/edits/publishes updates. Venture selection uses a minimal existing-venture summary, without inventory mutation rights. Explicit creation fixes the venture for the family's lifetime. Reads/previews create nothing.
- Draft saves require the exact draft revision and change no published content. Publish freezes the reviewed current Draft, records actual publication actor/time, clears its pointer, installs the Published pointer and records one publication event/outcome in the same commit.
- Prepare correction explicitly creates one replacement Draft from the current Published version; the existing publication remains visible. Correction publication requires the public reason and atomically supersedes the prior Published version, installs the frozen replacement and clears the Draft pointer. Preserve all earlier published content and timestamps.
- Confirmed discard applies only to unpublished work and retains its internal identity/audit. Wrong-venture unpublished work may be discarded and separately recreated; no family move, published deletion/withdrawal or in-place published editing.
- Repeated opening/saving/replay creates no extra families or versions. Request resolution and category edits cannot publish an update.
- The form explains that updates are venture-wide fictional information; customer names, purchase-specific amounts and private case details belong in support conversations.
- The customer feed shows the latest Published version of each permitted family with actual publication time and correction indicator/reason. Authorised earlier actually published versions remain readable in history. Drafts and Discarded work remain staff-only.
- Sort by actual publication time with stable tie-breaking. Draft/internal edits do not reorder the feed. Do not fan out updates into purchase/request timelines, create per-customer recipient records or require acknowledgements.
- Label the optional date **Target date - Demo**. Preserve and display its calendar value independently of browser timezone; do not convert it through browser-local midnight. Valid past, present and future dates are allowed, as is empty. Changing/clearing a published date requires a correction.
- Passing a target date changes no project, request, document, payment, bank, registration or handover state. Updates are simulated information, not completion certificates, legal commitments or a construction scheduler.

Focused checks will cover multiple families per venture; one-current-Draft/Published constraints; exact-revision saves and publication races; immutable historical content/times and venture links; required correction reasons; unpublished discard; replay without duplicate versions/events; audience-safe historical access; publication-only ordering with timestamp ties; and date-only validation/display across timezones without downstream transitions.

## Section 9 permissions and narrow contextual reads

- Enforce stable role IDs, ownership and relationships in services/selectors and UI. Customers access only their own legitimate purchase-linked requests. Support lists/works D10 requests and obtains context only through a validated request-to-booking relationship; no unrestricted customer, purchase, document or Finance browser.
- Resolve message, resolution, closure, private-note and related-request IDs to the exact request and booking. Same customer ownership does not excuse a wrong parent/purchase. Existing customer D06–D09 links retain their original guards; staff cannot use them to bypass the narrow D10 grant.

| Source | Permitted read-only Support summary | Excluded from D10 access |
| --- | --- | --- |
| Booking | Accepted customer display identity, booking reference, venture/plot context | Unrelated purchases/customers and raw source objects |
| D06 | Current required-document progress/readiness and public availability | Sample contents, submissions/reviews, agreement Drafts, private reviewer notes |
| D07 | Validated accepted sale, collected/outstanding amounts, evidence availability and missing-schedule indication | Raw ledger, payment instruments, receipt browsing and mutations |
| D08 | Validated purchase-linked bank name, public stage, last known update/availability | Packets, consents, queries, private notes, disbursement details and mutations |
| D09 | Public appointments, fictional registration reference/time, handover/acknowledgement states and current follow-up | Internal completion evidence, unpublished summaries, private notes and milestone writes |

- Reuse D07's validated integer-paise projection. Unavailable is never zero/Paid; bank-reported information is not a collection. D08 summaries use validated purchase/referral relationships, not customer-name matches or all of that customer's loans. Preserve truthful legacy assistance wording without inferred submission/sanction.
- Preserve recorded D09 historical completion alongside current follow-up. Each unavailable ancillary summary reports its own issue without disabling valid support actions. Live summaries stay separate from the frozen request identity/category and historic conversation.
- Support authors updates against the existing permitted demo venture catalogue. Customer feed/history/direct-version/preview/print access requires a current legitimate owned confirmed purchase in the update family's immutable venture. Earlier publication than the booking is allowed; no recipient snapshot is needed.
- When a selected purchase is supplied, validate that exact purchase/venture relationship. Another owned venture cannot satisfy it. Multiple eligible purchases in one venture do not duplicate aggregate feed entries. Guessed IDs confer no access. Only actually Published/Superseded versions are customer-visible; reads create no events/acknowledgements.
- Build explicit customer-safe response objects before returning. Exclude private notes, category audit history, update Drafts/Discarded versions, internal outcomes and raw audit/recovery metadata. Customers need current Active category choices and their owned requests' accepted category snapshots, not staff configuration history.
- Escape text and reject unsupported HTML, attachment and file-path payloads. Authorise actor and target before cached/replayed result return. These are local demo service guards, not production authentication claims.

Focused access checks will cover wrong-owner and same-owner/wrong-parent IDs across every child type; Support's request-scoped context; isolated ancillary failures; absent private/raw fields; direct update/history/preview access including pre-booking publications and selected-purchase mismatch; feed deduplication; existing department denials; and permission checks before replay/cache return.

## Section 10 typed asynchronous mock services

Use existing typed service conventions, shared validators, the short mock latency and the same persisted dataset. Illustrative operations group as follows; implementation names may follow existing conventions.

| Area | Operations |
| --- | --- |
| Categories | List permitted categories; Support create/update |
| Requests | Create, list, read; validate an optional `relatedClosedRequestId` in the same creation operation |
| Context | Read permitted purchase summaries through the selected validated request for Support |
| Conversation/lifecycle | Start work, public reply, Ask customer, Resolve, owner Reopen/Close |
| Private notes | Append a Support-only note, separate from public revision/activity |
| Published updates | List permitted updates, read history and exact version |
| Update authoring | Explicit create/save Draft, prepare correction, publish, confirmed discard |

Persist category configuration/internal changes; requests/messages/public events/private notes/immutable resolutions/closures/reopening references; update families/versions/publication history/pointers; terminal operation results, recovery handles and the independent D10 scenario. Do not create a parallel store.

Use typed success and permission, validation, not-found/unavailable, stale-context, conflict and simulated-failure outcomes. Protected missing/foreign records must not leak another customer's identity or details in an error. Role/ownership checks apply to every operation and permitted projection, not just navigation.

Reads, filtering, composer opening, previews and printing are side-effect free. Reuse manual refresh and ordinary post-action re-fetch; no background polling, remote API, external-delivery claim or separate storage system.

Focused service checks will cover typed error branches without protected-data leakage, read-only operations with unchanged dataset/history/scenario, latency/context cancellation, and current-state re-fetch after actions. Detailed durable replay, failure consumption and recovery behaviour will follow the remaining sections.

## Section 11 atomic mutations, revisions and replay

Bind each invocation to the active actor/role and operation; exact booking/request/category/update/venture and child targets; stable operation ID, canonical material payload and relevant revisions/pointers; current profile-switch counter, view generation/cancellation context and reset generation. First creation uses its valid parent and operation identity (booking for requests, venture for update families). Authorising replay of a failed creation must not require the business object that was never created.

Final commit order:

1. Re-read the latest canonical dataset and current session context.
2. Validate actor/role, ownership and target/parent relationships, reset generation and current invocation profile/view context.
3. After authorisation, return an exact terminal outcome before current lifecycle, category-Active or Draft eligibility checks. Reject operation-ID reuse with changed actor/operation/target/material content.
4. For new work, validate relevant revisions, prerequisites, uniqueness and chronology.
5. Apply only the eligible D10 scenario and a narrow patch to the latest dataset.
6. Persist business changes, required events/pointers and terminal outcome coherently. Publish success only after save.

Do not await between final checks and save or write the pre-latency dataset. Reuse the existing stronger commit mechanism when available. Local browser persistence does not imply production multi-device transactions.

Conflict scope:

- Public mutations protect their request's public revision; Close/Reopen additionally bind its exact current resolution.
- Private notes append to the latest collection independently of public revision and recheck non-Closed state. Concurrent notes must not overwrite one another.
- New requests protect reviewed category revision/activity and booking/related-request links.
- Category edits protect that category revision and current normalised-name uniqueness.
- Draft edits protect the exact Draft; correction creation, publication and discard protect family pointers and relevant version revisions.
- Unrelated requests, private notes, categories, ventures, marketing and ancillary source statuses do not cause global conflicts. Current source readiness is not a support gate.

Compound saves must keep all required evidence together: request/context/category/initial message/reference/event/outcome; Ask/question/Awaiting customer; owner reply/resume; resolution/public note/current pointer; Reopen/reason/prior-resolution link/pointer clearing; Close/owner/closure/exact resolution; and correction publication/frozen replacement/supersession/pointers/event/outcome.

Durable replay/recovery:

- Preserve terminal Succeeded and Failed outcomes with original immutable IDs/references/times. Exact success replay survives later closure, category deactivation, resolution reopening and correction publication without duplicating any record/event or reverting current pointers.
- Return the historical outcome, then read canonical current view state; never display the old result as today's state.
- Known failure replay returns that failure without consuming a scenario. Explicit retry after known failure uses a fresh operation ID and current validation. Unknown/lost responses resolve the original ID before offering a fresh action; retain scoped recovery handles across navigation/refresh.
- Durable identity includes actor, operation, target, material payload and reset generation. Profile/view counters are invocation-only. Fresh authorised recovery uses current counters within the original reset generation; pre-reset operations cannot be revived.
- Distinct operation IDs may create distinct genuine requests, but mutually exclusive Close/Reopen and family uniqueness remain enforced at commit. Same-operation replay cannot append twice.
- No-op existing-record returns, stale conflicts and impossible transitions consume no scenario. Real persistence failure exposes no optimistic success or partial records and requires original-operation recovery before another commit.

Focused checks will cover failed-first-creation replay through its parent; changed-payload conflicts; historical success/failure replay after state changes; private/public conflict separation; concurrent close/reopen, notes and update versions; same-ID duplicate intake versus distinct genuine submissions; scoped navigation/refresh recovery; no broad conflicts; and storage failure without optimistic publication.

## Section 12 independent failure control and stale-work protection

Add **Next support/update action: Success / Failure** in the established Demo Controls. It applies only to eligible explicit D10 category mutations, request creation, public replies/actions, private notes, update Draft creation/save/correction/discard and publication. Keep every D01–D09 scenario independent.

- Validate actor, relationships, lifecycle, revisions and input first. Reads/previews/printing/form opening, unchanged no-op saves, validation/stale conflicts and terminal replay consume nothing.
- One eligible compound action consumes one scenario. Success persists the coherent business result.
- Simulated Failure consumes that D10 Failure once, resets the next value to Success and persists only internal Failed operation metadata plus the control change. No request/message/note/category/resolution/closure/update content or pointer/business history changes.
- Retain safe entered text. An explicit retry uses a fresh operation ID and revalidates; exact failed-operation replay preserves its historical failure without another consumption. Real persistence failure cannot be reported as a successful save or treated as a confirmed simulated outcome.

Invalidation and recovery:

- Increment the profile-switch counter on every switch, including away/back to the same actor. Invalidate view generation/cancellation context on request, booking, venture, editor or profile-context changes and on leaving/reopening a relevant view.
- Reject obsolete invocations before uncommitted writes. Ignore stale read/mutation responses before rendering, including A→B→A. Update previews and feeds must be bound to their venture/purchase just as conversations are bound to requests.
- Navigation does not undo a durable commit; recover its original outcome with fresh authorised invocation context. Immediately clear protected detail/query/recovery displays when profiles change.
- Confirmed Reset Demo restores coherent D01–D10 seed configuration, clears intended D10 business/history/outcome records and scenarios, and advances reset generation. Old callbacks/recovery handles cannot recreate pre-reset data.

Focused checks will cover isolated scenario consumption; no-op/read/invalid/replayed operations consuming nothing; every simulated-failure mutation leaving all business records/history untouched; one consumption for compound actions; retained drafts and explicit fresh retry; storage uncertainty; profile-away/back and view A→B→A rejection; stale preview/feed isolation; durable-result recovery after navigation; and reset invalidation across every prior module.

## Section 13 conservative migration and source preservation

- Extend the existing schema and storage identity once: add the prepared Support profile only if absent, initial categories, empty D10 collections and the independent control. Preserve all D01–D09 records and compatible genuine D10 data.
- Repeated loading/migration retains edited, renamed and inactive categories; never reseed intentional configuration. Existing requests with trustworthy immutable category snapshots remain usable if the live category is missing or inactive.
- Migration and reads create no requests per booking, conversations, resolutions/closures, backdated activity or published sample updates. Example wording may be unsaved form help, not persisted completed activity.
- Preserve and flag unsupported legacy statuses, invalid owner/booking/venture links, missing resolution evidence and contradictory version pointers. Do not coerce records into New/Closed/Published, invent missing evidence or assign another owner.
- Absent/unavailable ancillary summaries remain distinct from corrupt core request identity. Ancillary issues do not prevent otherwise valid support. Reads may derive display context but cannot rewrite historical request/category/message/publication snapshots.
- Migration is idempotent with no namespace switch, destructive reseeding, automatic reset or hidden replacement. Unsupported D09 completion stays needs-review; a support response does not manufacture its missing evidence.

Every D10 business action must preserve:

| Authoritative source | Records that D10 must not modify |
| --- | --- |
| D01–D03 | Plot allocation/availability; accepted booking/customer/property/commercial snapshots; inventory and campaign configuration |
| D04–D05 | Enquiry conversion/quotation relationships and accepted payment schedules |
| D06 | Submissions, review decisions, agreement versions and customer acknowledgements |
| D07 | Payments, allocations, receipts, verified financial evidence/balances and terminal collection outcomes |
| D08 | Authorisations, submitted packets, stages/queries and reported disbursements |
| D09 | Appointments, registration evidence, handover versions/completion and owner acknowledgement |

Resolving/closing support or publishing an update does not fulfil, reverse or automatically repair any source issue/milestone. Each earlier module remains authoritative for its records.

Focused preservation checks will migrate representative D09 data and compatible existing D10 data repeatedly; retain category edits/inactivation and valid snapshots with missing categories; create no fictional activity; preserve unsupported/corrupt originals with truthful issues; and compare all earlier-module business evidence before/after D10 actions, including resolution and publication. These checks must also retain the existing D09 legacy needs-review behaviour.

## Section 14 acceptance checks

Read the supplied attachment and preserved all **42 numbered checks verbatim** in [ACCEPTANCE-D10.md](ACCEPTANCE-D10.md), with individual status/evidence columns. They are currently **Not run** for D10. The earlier 464-test foundation result does not count as D10 implementation or UI evidence, and source reading alone cannot pass a runtime/UI check.

Use the existing test conventions and controlled fictional fixtures, supplemented by the short UI walkthrough. Focus on request eligibility/identity, categories/snapshots, explicit transitions/resolution cycles, public/private revisions, follow-ups, versioned venture updates/date-only targets, ownership/exact-parent projections, atomic failure/replay/recovery, profile/view/reset invalidation, migration and source preservation. Include compact/mobile/keyboard/forms/dirty-state verification and post-handover tracking.

Report each check as Passed, Failed or Not run with brief actual evidence. Keep unavailable/unexecuted browser checks explicit. Do not add production-security certification, live messaging/integration testing, legal review, broad load tests or an unrelated reporting module.

## Confirmed integration points

- There is no existing Customer Support prepared role or route. The D06 `support` sample category denotes a fictional supporting-note fixture and must not be repurposed as a role.
- `domain/types.ts` defines the demo modes; `persistence/workspaceStorage.ts` validates their saved values. Both must recognise the new stable Support mode when it is introduced.
- Existing staff identities use fixed IDs and role identifiers. The new Customer Support Team (Demo) identity must remain distinct from `state.profileId`, which selects the prepared customer.
- `App.tsx`, `Header.tsx`, `DemoControls.tsx` and `hooks/useRoute.ts` coordinate staff entry, labels, routes and customer-context restoration. Their current Inventory fallback must not become the new Support destination or grant.
- Existing `setDemoMode` advances the context epoch on a changed profile mode. Support must participate in the same profile/reset protections and protected-view clearing.
- Earlier services check their own explicit department roles. D10 must add narrow authorised context projections instead of granting Support access to full Sales, Documents, Collections or bank records.
- `components/Account.tsx` already composes Documents and Registration navigation guards and keeps existing module links inside the selected purchase. Add the Support guard to this composition rather than bypassing it or replacing another module's guard.
- `services/registrationView.ts` provides an ephemeral generation/abort pattern that invalidates every view exit. Reuse the pattern for request/venture selection changes as well as profile/reset changes; the response must still belong to the displayed context before rendering.
- `utils/format.ts` explicitly formats instants in Asia/Kolkata. Preserve the distinction between these instants and date-only update targets.
- `confirmedDocumentBooking` in `domain/documents.ts` verifies the unique purchase, owner/property relationships and original successful booking-payment/receipt evidence independently of document readiness or later collections. Reuse that purchase-identity validation with explicit D10 ownership checks; do not use the D09 registration readiness gate to determine support eligibility. Section 9 summaries must remain separate, independently unavailable projections.
- Existing D06 readiness, D07 `collectionProjection`, D08 status validation in `registrationPurchaseContext.ts`, and D09 public readers contain the relevant evidence rules. Their department-facing entry points also enforce their own roles and may expose more than Support permits. Reuse/extract narrowly scoped calculation/projection internals behind a D10 request access check; do not impersonate another role, broaden an existing endpoint, or return a full source projection and rely on UI hiding.
- `services/mockRuntime.ts` supplies the existing 850 ms delay, AbortSignal handling, reset-generation/customer/profile-epoch checks and injectable test clock/delay. `mockRegistrationService.ts` demonstrates typed protected reads against the latest store state. Extend these conventions for D10 without introducing another async or persistence framework.
- The existing registration mutation service wraps its final synchronous `store.update` commit in `navigator.locks.request(BRAND.storageKey, ...)` when available and otherwise uses the same local commit directly. Preserve this existing mechanism for D10 and recheck invocation context inside the final commit; do not downgrade it or describe it as distributed coordination.

Sections 3–14 work was specification recording and, where relevant, source inspection only. No D10 screen, category service, contextual endpoint, migration or lifecycle has been claimed as implemented or tested; the prior 464-test baseline remains unchanged and was not rerun for these documentation-only updates.

No incomplete placeholder workspace, speculative request states, sample tickets or published updates were added. Implement the role and navigation together with the specified services/screens once the remaining rules are available. Preserve the D09 checkpoint and prior handoff; do not begin D11.
