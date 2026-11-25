# D06 browser evidence — 23 November 2026 IST

Running local Vite application; automated browser UI interaction through CUA. QA used **127.0.0.1:5183**, separate from the user's **localhost:5183** storage. No real payment, identity, bank, calendar, notification or government service was contacted.

## Completed journeys

- Entered Documentation Team through Demo Controls. All six independent scenario controls were visible. Created checklist revision v2, changed name/instruction, tested Escape → Keep editing, then published. Active fields read-only.
- Directly booked available River Oaks Plot 12 as Aarav. Booking RT-D01-0001 showed accepted sale ₹10,34,251.30, separate demo booking payment ₹50,000 and balance ₹9,84,251.30. Accepted 50/50 schedule: ₹4,92,125.65 each, due 23 December 2026 and 22 January 2027. Loan Not requested and Registration Not started remained separate. Automatic case used checklist v2.
- Submitted both Required sample variants A. Documentation requested customer-sheet correction with a public message and a separate private marker note; accepted the address sheet. Customer saw the public message and zero occurrences of the private marker. Replaced customer sheet with variant B; Documentation accepted it. Required 2/2 became Ready for demo while Optional remained Missing.
- Explicitly generated/shared summary v1. Opening it left acknowledgement unchecked and action disabled. Set document Failure, explicitly ticked acknowledgement and attempted it: failure with no acknowledgement. Retry succeeded. Replaced accepted Required sample again: readiness returned to In progress, old review and summary acknowledgement remained.
- Created replacement v2, saved a changed fictional note and shared it. Current v2 was unacknowledged; superseded v1 retained its acknowledgement. View/Print route rendered accepted amounts and original schedule.
- Changed to Meera while on Aarav's summary URL: permission error, no summary heading/content. Switching back restored permitted access. Reload preserved current v2, historical v1 and ownership.
- At 390×844: summary, purchase Documents section and read-only checklist editor remained usable. Measured document width 375 px inside 390 px viewport, no horizontal overflow. Clean Escape returned focus to Open checklist with a visible solid outline. Dirty Escape preserved entered edits.
- A fresh same-origin tab had exactly one Payment schedule section and no console errors/warnings. Earlier duplicate-key diagnostics were from a development issue repaired before this final observation.
- Confirmed Reset Demo only on the QA origin. Purchases/cases became empty, sample Active checklist v1 restored. Temporary QA tabs were closed, viewport reset, and the existing localhost customer preview remained available. User localhost data was not reset.

## Screenshots

- d06-staff-case.jpg — desktop accepted Required samples and separate case progress.
- d06-summary.jpg — saved printable replacement summary with accepted schedule.
- d06-summary-mobile.jpg — full summary at mobile width.
- d06-customer-mobile.jpg — customer document readiness separated from purchase stages.
- d06-checklist-mobile.jpg — read-only published checklist on mobile.

These show actual running UI after the described actions. Screenshot records are review evidence; QA transactions were subsequently cleared by confirmed QA reset.

## Unrun / scope limits

The actual OS print dialog, printer output and generated PDF were not exercised. “Print verified” is not claimed; the saved print view, content and permission route were exercised. A foreign-timezone browser session and exhaustive screen-reader/device testing were not repeated. Existing automated clock/ownership/regression checks passed. Controlled tests, rather than UI time travel or multiple production users, cover stale/race/migration/storage-failure cases. No production or legal certification is implied.
