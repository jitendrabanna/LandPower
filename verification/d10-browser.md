# D10 browser verification — 25 November 2026 IST

Running Vite application: http://127.0.0.1:5183/ . Production build also serves HTTP 200 at http://127.0.0.1:4183/ after starting `npm run preview`. The preview was initially not running; it was started and verified. The existing browser dataset was preserved, without Reset or state injection. All new demo records below came from ordinary UI/service actions.

## Observed results

- Aarav's existing confirmed RT-D01-0001 / River Oaks Phase-II plot 12 was already fully collected and through D09 registration/handover/acknowledgement. Current document progress was 1/2 Required accepted following a prior replacement.
- My Purchase → Support & Updates started empty. Intake prefilled owner/purchase/property. Submitted **DEMO-SUP-00001**, Fictional handover follow-up, under General, at 06:49 IST.
- Support opened directly from its prepared profile. Saved a clearly separate PRIVATE DEMO note at 06:50. **Ask customer** at 06:51 posted one public question with Awaiting customer. The owner saw the question and no private note.
- Owner replied at 06:53, atomically returning to In progress. Support resolved at 06:54 with a public explanation separating current sample review from historical handover. Resolved exposed owner Close/Reopen, with ordinary replies unavailable.
- At **390×844**, the owner selected the unchecked closure confirmation using Space, moved to Confirm using Tab, and submitted using Enter. Visible keyboard focus and compact single-column context were observed. **Closed** at 06:55 retained the conversation and offered a follow-up; no public edit control remained.
- **DEMO-SUP-00002** was created at 06:56 as a separate same-purchase follow-up. The Closed-parent reference was prefilled, prior conversation/private notes were not copied, and View prior Closed request remained available. Closing its unsaved form first showed Discard unsaved edits; Keep editing retained all entered text.
- Set only **Next support/update action: Failure**. Creating Fictional community guidance failed with the entered name/description retained. Explicit Save category retry created exactly one list entry and opened the editable saved category without a stale warning.
- Renamed General to **General guidance**, set Inactive, and saved. Earlier requests retain their General snapshot; controlled tests additionally exercise existing lifecycle actions, missing live category and changed/new choices.
- Created and published **Fictional community information session**, River Oaks Phase-II, target **10 December 2026**, version 1 at 06:59. Prepared a correction, changed its public wording and target to **12 December 2026**, supplied a correction reason, saved and explicitly published version 2 at 07:01.
- Owner's venture feed showed the current publication/correction. Customer history exposed only Published/Superseded versions. Opening v1 showed its original body, target 10 December and original 06:59 publication time; v2 remained current with its 12 December target and correction reason. No staff edit/correction control appeared for the owner.
- Accepted/collected **₹10,34,251.30**, outstanding **₹0**, original ₹50,000 booking and two ₹4,92,125.65 instalments remained unchanged. HDFC stayed Under review; documents remained 1/2; registration **DEMO-REG-0001-c616ea55**, historical handover and owner acknowledgement remained recorded with Current follow-up needed. Plot 12 remained allocated.

## Evidence and boundaries

- [Mobile keyboard closure](d10-mobile-closure.jpg)
- [Owner follow-up](d10-customer-followup.jpg)
- [Simulated failure retaining text](d10-failure-retained.jpg)
- [Customer publication/history](d10-customer-update.jpg)

The viewport override was reset. The working review tab remains available. Normal reads/previews produced no business activity; controlled suites prove no scenario consumption, direct-ID/parent ownership, public/private projections, two resolution cycles, Close/Reopen races, category conflicts, competing publication, same-ID lost-response recovery after store restart, true storage failure, profile/view/reset invalidation and migration.

The full two-resolution/reopen cycle is controlled-service evidence, not claimed as a second manually executed browser cycle. Actual browser timezone switching and native OS print/PDF output were not run. Calendar rendering was executed in separate Node processes under UTC, Los Angeles and Auckland. No production-security, live messaging/integration, legal or load-test expansion was performed.
