# D08 acceptance — D08-R01 review checkpoint

Received requirements: sections 1–15. Core workflows and preservation checks are verified; the section 15 walkthrough and handoff are complete. No material implementation blocker is currently known. This is ready for user review, not user approval. D09 has not started.

## Actual commands and results

| Check | Result | Evidence |
| --- | --- | --- |
| D01–D07 baseline lint/tests/build | Passed: 280 tests | verification/d08-baseline-check.txt |
| Prerequisite projection repair | Passed: 281 tests | verification/d08-prerequisite-check.txt |
| Current full check | Passed: 311 tests, 0 failed/skipped/cancelled; ESLint zero warnings; TypeScript/build passed | verification/d08-check.txt |
| Focused D08 tests | Passed: 30 tests within full suite | tests/bank.test.ts |
| Browser workflow | Passed for observed cases below | verification/d08-browser-check.md |
| Section 15 walkthrough/handoff | Complete; added integrated controlled sequence passed | WALKTHROUGH-D08.md, HANDOFF.md, section-15 test in tests/bank.test.ts |

During development, new test fixtures initially included an unsupported contact ID, an omitted collection recovery setup, and two lint `prefer-const` issues. Those were corrected; they are not remaining failures. Baseline prerequisites were actually inspected and run; no missing module was assumed complete.

The build succeeds with the inherited >500 kB JS advisory (about 703 kB minified / 190 kB gzip). No dependency, framework, backend or storage namespace was added.

## Section 14 acceptance mapping

| # | Status | Evidence |
| --- | --- | --- |
| 1 | Passed | Full D01–D07 regression suite; preservation and independent-scenario fixtures. |
| 2 | Passed | Finance browser tabs/list/detail; Sales source entry and service role checks. |
| 3 | Passed | Browser prefill; no-referral-side-effect tests compare purchases, sales, documents and catalogue. |
| 4 | Passed | Real booking and venture-enquiry-without-plot fixtures; indicative/accepted source snapshots. |
| 5 | Passed | Source/bank duplicate and alias graph checks; existing return preserves entered text. |
| 6 | Passed | Second-bank grant test; immutable submitted banks; no same-context terminal reapplication. |
| 7 | Passed | Explicit Finance link fixture; source/purchase parent checks; same referral links in customer areas. |
| 8 | Passed | Demo Bank A preservation/migration fixture; old A/B model retained unchanged, no route mapping. |
| 9 | Passed | Role, foreign owner, grant/bank/package checks before new operations and replay. |
| 10 | Passed | Material version/grant tests; private note and live-collection preservation tests. |
| 11 | Passed | Authorisation-only browser check; coherent combined success/failure service tests. |
| 12 | Passed | Controlled withdrawal-first/send-first orderings; historical replay never reactivates a grant. |
| 13 | Passed | Failed send has no reference/event; competing sends create one correlated acknowledgement. |
| 14 | Passed | Exact open-query/version/grant relationships; separate unchecked browser authorisation. |
| 15 | Passed | Browser query failure/retry; service assertions keep Open on failure, Responded on success. |
| 16 | Passed | Further-query fixture and terminal-stage transition guards. |
| 17 | Passed | Same-owner cross-purchase submission rejection and exact case/item/version checks. |
| 18 | Passed | Generic-only prebooking selection; D06 replacement leaves saved descriptors unchanged. |
| 19 | Passed | Finance disclosed-sample reuse, Sales redaction and no live collection totals; generic catalogue excludes D08. |
| 20 | Passed | Explicit customer/staff projections, protected preview, strict public packet contract; adapter receives a cloned public-only snapshot. |
| 21 | Passed | Duplicate event ID/content, correlation, sequence gap and old-query replay fixtures. |
| 22 | Passed | Deterministic sequence 1–7 includes initial and query-response acknowledgements. |
| 23 | Passed | No-change/unavailable retain stage/amounts and create no public business event. |
| 24 | Passed | INR 6,00,000 → 5,50,000 version fixture; sanction 5,00,000; cumulative 2,00,000 → 3,50,000; decreasing/oversized reports reject; exact safe paise parser fixtures. |
| 25 | Passed | Bank events compare earlier financial/document data unchanged; real collection fixture retains historical packages/summaries. |
| 26 | Passed | Historical successful/failed outcome replay and changed-request conflict tests. |
| 27 | Passed | Lost-write acknowledgement and new-store recovery with the same identity; browser reload retained results. |
| 28 | Passed | Competing sends, two query replies and obsolete/withdrawn authorisation checks. |
| 29 | Passed | Delayed service profile-away/back, reset and stale-read tests. |
| 30 | Passed | Repeated migration; representative booking/schedule, D06 shared summary/acknowledgement, D07 collection preservation; no fake bank evidence. |
| 31 | Passed | Read/preview byte-preservation tests and independent scenario assertions. |
| 32 | Passed within smoke scope | Browser unchecked controls, dirty editing, labels, focus and responsive bounds. Approved Land Power branding explicitly overrides older Radiant template wording. Exhaustive accessibility/device checks unrun. |
| 33 | Passed | Later Sales link preserves two submitted same-bank referrals; initial Draft collisions block sends, submitted queries/refresh continue independently. |

## Section 15 review evidence

The additional integrated fixture starts with Sales enquiry preparation, has the owner select a fictional sample and authorise, then Finance submits it. A query response uses a separately selected sample and customer grant. Sanction, Unavailable and cumulative disbursement preserve known state. Finance subsequently links a real matching booking; source-scoped service reads from both My Enquiries and My Purchase resolve the same referral. Original packet/grant history and D01–D07 records stay unchanged. A separate IDBI referral retains independent grant/reference/stage and the original Demo Bank A assistance remains historical. This is controlled service evidence, not a claim that every step was repeated in the browser. The earlier browser observations are recorded separately.

## Limits and unrun checks

- Browser-only simulated roles; no production authentication, cross-device or production-safe multi-tab locking, genuine financial/consent certification or external bank side effect.
- Actual bank APIs, real documents, real decisions, EMI/interest, settlement/reconciliation, legal validation and deployment are excluded and unrun.
- Physical print/PDF, a separate foreign-timezone browser and exhaustive assistive-technology checks were not run for D08. Existing controlled IST tests and older print/access tests pass in the regression suite.
- The user's main browser dataset was not exported or overwritten. Preservation is verified with representative in-memory D07 fixtures and existing isolated QA browser records, not a claim to have exhaustively inspected every user's browser record.
- No remaining failed or blocked core checks. User review/approval is pending. D09 is not authorised by this handoff.
