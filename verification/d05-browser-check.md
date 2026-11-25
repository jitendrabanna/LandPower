# D05 browser verification — 23 November 2026 IST

Local React/Vite application, in-app browser. QA origin **http://127.0.0.1:5183/** is separate from the user's **http://localhost:5183/** review storage. No real payment or external sharing. Existing localhost records were not reset. The disposable QA origin was explicitly reset after these checks, and its clean customer site restored. Review tab remains open at localhost:5183.

## Passed browser sequences

1. Finance Team entry opened Payment Plans directly with the Land Power title/header, separate Demo / Simulated badge, original demonstration plan and defaults. Customer identity remained Aarav.
2. Created “Review 20 / 30 / 50” with River Oaks eligibility and 20/30/50% rows at 30/60/90 days. Preview basis ₹9,50,000 showed ₹1,90,000 / ₹2,85,000 / ₹4,75,000 and dates 23 Dec 2026 / 22 Jan 2027 / 21 Feb 2027. Activated and assigned River Oaks default together. Published fields became read-only.
3. View customer site → Plot 12 → Book Plot automatically selected the alternative. SUDA-area commercial price stayed ₹10,34,251.30, separate booking ₹50,000, basis ₹9,84,251.30. Preview rows: ₹1,96,850.26 / ₹2,95,275.39 / ₹4,92,125.65.
4. Customer enquiry ENQ-0001 → Sales → Generate → Share in My Account. Owned QUO-0001 showed saved plan/version and relative 30/60/90-day terms. It contained no internal notes. View/Print document showed Land Power and exact Inoficia credit. No physical printer/PDF output attempted in D05; inherited in-app print limitation remains.
5. Customer Continue to booking carried the quoted Version 1. Confirm Demo Booking created RT-D01-0001 and RCT-DEMO-0001, linked the enquiry, and opened My Purchase. Only ₹50,000 was paid; all rows were Unpaid/Upcoming. Next amount due ₹1,96,850.26 on 23 Dec; currently due ₹0; original accepted IST date 23 Nov. Loan Not requested and Registration Not started remained separate.
6. At 390×844 CSS viewport, purchase rows became readable cards. Measured page width 375 and schedule table width 308: no page overflow. Finance editor measured client/scroll width 358/358; preview 322 and table scroll 304. Screenshots saved.
7. Create revision → change final offset to 120. Dirty close showed Discard unsaved edits; Keep editing retained it. Next finance configuration action Failure → Activate displayed failure with entered 120 intact. Retry activated Version 2, retired Version 1, retained default. History showed one successful activation for that change (plus the earlier revision/create operations), no failed entry. Refresh preserved versions/history/defaults.
8. Existing purchase still showed Version 1 and final due date 21 Feb, rather than the revised 23 March. Shared quotation still showed Version 1 / 90 calendar days. Meera profile showed No purchases yet; switching back restored Aarav's accepted schedule. Receipt retained the original sale/booking/balance and truthful milestones.
9. Direct Plot 11 booking without enquiry: set Next payment Failure, confirm → no booking/receipt, plot Available. Explicit retry succeeded as RT-D01-0002 with Version 2 and 120-day final due date. This was a second purchase, not duplicate success from the failed attempt.
10. Browser error log was empty. Confirmed Reset Demo restored exactly one Demonstration 50 / 50 Active/default plan and cleared test transactions/history. No pending callback recreated old data (controlled service tests cover delayed resets/races).
11. Final keyboard check: Tab from Close panel moved to Demo Controls with visible solid focus outline; Escape closed a clean editor and returned focus to its selected plan row. Escape on a new dirty draft opened the discard dialog; Enter on Keep editing retained “Unsaved keyboard check”; a second Escape and Enter on Discard changes closed it without a save. The clean QA customer view was restored and the QA tab closed.

## Evidence and limits

- `d05-finance-editor.jpg`: final seeded editor and amount/date preview.
- `d05-finance-desktop.jpg`: version/default list from the revision journey.
- `d05-finance-mobile.jpg`: mobile Finance workflow.
- `d05-purchase-desktop.jpg`, `d05-purchase-schedule.jpg`, `d05-purchase-mobile.jpg`: accepted schedule, separate deposit, due totals and unpaid rows.
- `d05-shared-quotation.jpg`: saved printable quotation with relative terms.
- Screenshots are test evidence, not added seeded customer transactions.
- Controlled tests, rather than browser time travel/storage injection, cover migration fixtures, unsupported bytes, payment allocations, midnight rollover, quote/default races, missing/zero schedule states, stale editors and committed retry after retirement.
- Foreign-timezone browser and physical/PDF print output were not verified. Date invariance was exercised in three process timezones. This was basic keyboard/responsive QA, not a full assistive-technology audit.

Designed & developed by Inoficia.
