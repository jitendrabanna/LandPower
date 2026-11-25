# D09-P10 browser check — 24 November 2026

Existing review tab: http://127.0.0.1:5183/ . Primary localhost dataset was not reset or populated with test business records. Existing review purchase RT-D01-0001 was used; its prior booking, paid instalments and bank referral were retained.

Passed observations:

- Documentation → Registration & Handover displays one compact filtered list with accepted customer/property context and separate registration/readiness/appointment/handover states.
- Paid purchase with missing Required samples displays Pending items, 0/2 accepted, verified zero total outstanding and a disabled Record demo registration action. Scheduling remains accessible.
- Unsaved fictional venue text prompts Discard / Keep editing, retains values on Keep editing, and discards only on explicit confirmation.
- An invalid blank native date-time entry was rejected without creating an appointment/case; venue/instructions/private note were retained.
- Explicit Begin preparation created a case. After the development reload, list displayed Preparing and retained the purchase context.
- A separate explicit private-note save completed and its time/text appeared only in staff notes.
- Owning customer My Purchase showed Preparing / Pending and no private-note text or internal preparation event.
- Switching from Aarav to Meera displayed Meera's No purchases yet state without Aarav's tracking content. Browser left in that state.
- Desktop layout screenshot saved at d09-workspace-section10.jpg. No real external operation occurred.

Incomplete/unrun:

- The browser automation's native datetime-local fill did not produce a value; a second supported-format attempt failed. No successful appointment save is claimed from this UI attempt. Controlled service/time tests cover future/IST validation, save, reschedule, completion and cancellation.
- The requested 390×844 viewport override did not change the measured 1280px viewport. It was reset. Mobile layout is therefore unverified in this browser session.
- Full eligible registration → shared handover → staff handover → owner acknowledgement UI/print walkthrough was not run. Its coherent saved-service sequence passed automated tests.
- Actual OS printing/PDF export and exhaustive keyboard/screen-reader testing were not run. Existing modal focus restoration and explicit dirty-edit controls were exercised during the form review.

Browser-only test records: one truthful D09 preparation case and one private verification note on the existing review purchase; no appointment, registration, handover, acknowledgement, payment or bank update was fabricated.
