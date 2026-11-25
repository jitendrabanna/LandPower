# D08 browser verification — 24 November 2026 IST

Used the existing local app with the computer-use browser tools. Functional mutations were confined to the separate `http://127.0.0.1:5183` QA origin; the user's `localhost:5183` saved dataset was not reset or seeded with test history. The pre-existing QA purchase/collections were reused.

Passed observations:

- My Purchase opened its source-prefilled referral creation form; a saved INR 6,00,000 package showed accepted sale, original booking amount and Balance at booking separately from the current zero live balance.
- Authorisation initially unchecked and action disabled. A dirty public note disabled authorisation. Closing prompted Keep editing / Discard; Keep editing retained text. Reload latest kept the unsaved text separately for comparison.
- Authorise for Finance kept the stage Draft. Finance navigation showed Payment Plans, Collections and Bank & Loans. Finance submitted the already authorised package without a customer-authorisation control.
- Explicit Demo Controls → Under review plus Refresh bank status advanced the saved stage. Controls listed stage-valid choices only.
- A second explicit update raised a public query. Finance saved an answer but saw Awaiting the owning customer's exact-version authorisation. The customer opened the same reference directly from My Purchase.
- Query-response authorisation started unchecked. A simulated failed combined send retained the query/open stage and grant, displayed a failure and offered Try again. Explicit retry succeeded; the stage returned to Under review and remained after browser reload.
- Keyboard Tab from the dialog close control reached Refresh bank status inside the dialog, with visible focus. Shared dialog focus handling remains in use.
- A 390 × 844 viewport was exercised, with document scroll width 375 (no page-level horizontal overflow). The viewport override was reset. This was a limited responsive smoke check, not exhaustive device certification.
- Exact Land Power logo/name, Demo / Simulated indications and Designed & developed by Inoficia. remained visible.

Screenshot: [Customer referral with preserved bank progress](d08-customer-referral.jpg). This QA record was first sent before the display-reference shortening; its saved original long demo reference is intentionally preserved. New sends use compact references. Browser checks do not rewrite historical references.

Not rerun: every earlier D01–D07 browser walkthrough, physical printing/PDF output, a separate foreign-timezone browser, full screen-reader matrix. Regression/service/controlled-clock tests remain in the suite. No external bank, payment, messaging, or legal-consent validation was attempted.
