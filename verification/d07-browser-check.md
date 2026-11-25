# D07 browser review — 24 November 2026 IST

Local Vite application, isolated **http://127.0.0.1:5183/**. User's **localhost:5183** records were not reset or edited by this QA. Land Power branding retained.

Passed observations:

- Finance entered Payment Plans directly, showed the fictional 50/50 defaults, and opened Collections with an honest empty state.
- View customer site restored Aarav. Direct River Oaks plot 12 booking accepted sale **₹10,34,251.30**, original booking payment **₹50,000**, balance **₹9,84,251.30**, two accepted instalments of **₹4,92,125.65** due **2026-12-24** and **2027-01-23** IST. No Sales/document prerequisite was added. Document case/checklist appeared with Required accepted 0/2.
- First instalment preview showed accepted context, read-only full amount and Not yet due. Confirm created success/receipt and totals **₹5,42,125.65 collected / ₹4,92,125.65 outstanding**.
- Receipt RCT-INST-0001 showed Simulated payment, source Simulated customer payment, actual IST timestamp, exact credit and Balance immediately after this payment ₹4,92,125.65.
- Returning from the receipt exposed Check this attempt; it recovered the same success. Done cleared the recovery handle, not the business evidence.
- Next instalment Failure produced Failed — not collected, unchanged totals, no success receipt. Try again loaded current final-row terms; explicit confirmation succeeded once.
- Full browser refresh before dismissing success recovered RCT-INST-0002. Total collected then equalled **₹10,34,251.30**, outstanding ₹0. Both rows Paid, no next payment; Loan Not requested, Registration Not started and Documents In progress/0 of 2 remained separate.
- Payment history showed original booking once, two successful instalments and a separate failed attempt without a receipt.
- Finance saw identical settled totals and history, could open the receipt, and had no payment or manual Paid action. Old receipt RCT-INST-0001 retained its saved historical balance after final settlement.
- Mobile 390×844 receipt and Collections drawer had no document horizontal overflow; visible labels remained readable. Drawer Enter/Escape worked and focus returned to the purchase row.
- Meera's direct navigation to Aarav's instalment receipt produced “This purchase is not available to the active profile”; Print was disabled and no receipt content rendered. Meera's My Purchase was empty.
- Final Next amount due summary showed None for the settled purchase. No captured browser console warnings/errors during the interaction pass.

Screenshots: d07-collections-desktop.jpg, d07-collections-mobile.jpg, d07-receipt.jpg, d07-receipt-mobile.jpg. Temporary QA tabs closed; viewport override reset. The QA origin retains its explicit test transactions for evidence; the source seed remains empty of collections.

Not run: physical/PDF print output or a separately configured foreign-timezone browser. Print-view ownership and saved-content read paths were exercised; controlled tests cover time boundaries, data preservation, corruption, storage uncertainty, concurrency, profile switches and reset. The normal demo has no legacy unscheduled or tiny purchase seed; those cases were verified with controlled fixtures without inserting fabricated history into the user's records.
