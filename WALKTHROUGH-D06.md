# D06 review — Documents

Open http://localhost:5183/ . Use Aarav Demo or Meera Demo and the profiles in Demo Controls. Keep existing saved records; Reset Demo is optional and clears demo transactions only after confirmation.

1. **Checklist:** Enter Documentation Team (Demo) → Checklists → Open checklist. Create revision, edit a label/instruction and Publish checklist. Active terms become read-only. Existing assigned cases retain their earlier version.
2. **New booking:** View customer site. Select an Available plot and Book Plot directly. Review current price/payment plan and Confirm Demo Booking. My Purchase shows the existing receipt/schedule plus the automatically assigned Documents checklist. No enquiry or document review is required to book.
3. **Submit:** In Documents, choose a fictional customer-details sample and Submit sample. Repeat for the Required address-details item. Optional supporting note may remain Missing.
4. **Correction:** Enter Documentation Team, open that booking's case and preview the current customer sample. Request correction with a Customer-visible correction message and a separate Internal reviewer note. Accept the current address sample.
5. **Replace/review:** View customer site → My Account → My Purchase. Confirm the correction is visible and the private note is absent. Replace the customer sample with variant B. Return to Documentation and accept that exact current version. Required accepted becomes 2/2, Ready for demo, while the Optional item remains Missing.
6. **Readiness independence:** Replace one accepted Required sample as the customer. It returns to Submitted/In progress; expand history to see the earlier acceptance. Payment, schedule, loan and registration states remain unchanged.
7. **Summary:** As Documentation, Generate draft in Agreement summary. Preview the accepted price, successful booking payment/receipt and saved schedule. Add/save an optional fictional explanatory note, then Share summary. This is allowed while document review is still In progress.
8. **Acknowledge:** As the owner, View/Print the current summary. Tick the initially unchecked acknowledgement control and Acknowledge demo summary. This acknowledges viewing only, not a legal signature. Documentation can Create replacement, save a different note and share v2. Old v1 and its acknowledgement stay in history; v2 starts unacknowledged.
9. **Legacy:** If an older purchase exists, Documentation sees Checklist not assigned. Use Assign checklist explicitly after reviewing its current Active version. A legacy purchase with no accepted payment schedule stays Payment schedule not configured in its summary.
10. **Failure/retry:** Set Next document action to Failure before a valid explicit save/review/submission/share/acknowledgement. The action reports failure and returns the control to Success; entered values stay available. Retry once. No duplicate business record/event is created. Other scenario controls remain independent.

For deeper checks, read ACCEPTANCE-D06.md and run `npm run check`. Automated sequences cover stale reviews, cross-customer/cross-case reads, both share/acknowledgement orderings, immutable snapshots, migration, successful replay and reset. Physical/PDF printing remains an environment verification limitation.

Designed & developed by Inoficia.
