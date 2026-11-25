# Land Power — D05 acceptance results

**D05 - Ready for review · D05-R01 · 23 November 2026 IST**

Client: Land Power (original Radiant). Developer: Inoficia. Internal project identifier: M_Inoficia_RL. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Actual commands and scope

- Baseline: `npm run check` passed 177/177 tests, ESLint, TypeScript and Vite build. No missing foundation or failing prerequisite. `verification/d05-baseline-check.txt`.
- Final: `npm run check` passed **216/216 tests** (177 regression + 39 D05), zero failed/skipped/cancelled; lint zero warnings; TypeScript and production build passed. Exact output: `verification/d05-check.txt`.
- Node 24.18.0 / npm 11.16.0. Existing dependencies and lockfile retained. New Finance tests reuse node:test; no separate framework.
- Development preview on http://localhost:5183/; port 5173 untouched. Browser QA used separate http://127.0.0.1:5183/ storage and restored its seed afterwards. Existing localhost review data was not reset.
- Browser functional/desktop/mobile checks passed as recorded in `verification/d05-browser-check.md`. Screenshots in `verification/d05-*.jpg`.

## Requested acceptance checklist

| # | Result | Evidence |
|---|---|---|
| 1 | Passed | 177 retained D01-D04 tests; browser direct payment failure/retry and enquiry-linked success, receipt and customer switching. |
| 2 | Passed | Draft/activation/revision/retirement/default service tests; browser alternative plan, preview, activation/default and revision. |
| 3 | Passed | One Draft/Active, duplicate replay, changed request conflict, competing same-family and stale revisions. |
| 4 | Passed | Explicit replacement/clearing, eligibility reduction, invalid references and default revision tests; atomic default publication in browser. |
| 5 | Passed | Default/unrelated Draft edits leave the reviewed exact plan valid; quote carries exact version. |
| 6 | Passed | Missing-default requires choice; no eligible plan can explicitly book without schedule; zero balance has no rows. |
| 7 | Passed | Required 20/30/50, 33.33/33.33/33.34 and one-paise 50/50 fixtures; safe-integer/BigInt overflow, precision, exact-total, row-order validation. |
| 8 | Passed (controlled) | IST Nov30 20:00Z → Dec1 +30 → Dec31; leap/month/year rollover; same computation under Los Angeles, Kolkata and Auckland process timezones. Browser entry displays IST. |
| 9 | Passed | Legacy Draft/no-plan/retired-plan share rejection; explicit refresh; Shared/Superseded immutable snapshots. Browser shared plan and later revision preservation. |
| 10 | Passed | Current plan/price/no-plan/date validation before payment; valid choice unaffected by unrelated changes. Browser quoted-version carry and default prefill. |
| 11 | Passed | Exactly one accepted schedule/payment/receipt plus optional coherent conversion; browser purchase rows and separate booking amount. |
| 12 | Passed | Failed payment has no purchase/schedule/conversion; stale/missing terms leave payment scenario untouched. Browser failure then explicit retry. |
| 13 | Passed | Committed retry after retirement/date change returns original purchase/schedule/date; changed payload conflicts; object-key order does not change semantic replay. |
| 14 | Passed | Deposit counted once; new instalments are Unpaid with zero paid; only explicit valid allocations count. Browser shows ₹50,000 separately. |
| 15 | Passed | Due today through IST day, overdue afterwards; partial/full evidence, tiny zero rows, invalid links/overallocations, no next item when settled. |
| 16 | Passed | Owner/parent direct schedule and quotation checks; Draft/history/private Sales data excluded from public responses. Browser Meera sees no Aarav purchase. |
| 17 | Passed | Legacy purchase remains unconfigured with unknown current dues; manual Sales linkage does not attach a schedule; settled legacy purchase has no fabricated future dues. |
| 18 | Passed | Representative D04 edits/history/Sales/visit/Shared quote/purchase survive repeated migration; genuine accepted snapshots/evidence retained; unsupported bytes preserved. |
| 19 | Passed | Valid Finance failure only consumes Finance setting; unchanged/invalid actions do not; lost-acknowledgement/storage retry; browser failure retains 120-day draft then one successful entry. |
| 20 | Passed | Pending role switch away/back, reset, stale read/save and competing booking/retirement sequences; browser reset restores one seed/default plan. |
| 21 | Passed within stated scope | Desktop and 390px mobile layouts, labelled controls, dirty warning/retained draft, native focus behaviour, loading/error/read-only states; approved Land Power branding and exact credit. Keyboard details recorded in browser evidence. |

## Unrun / limitations

- **Physical print / browser-generated PDF not verified.** Saved quotation/receipt document contents, owned access, relative plan terms and print controls were inspected. The inherited in-app print-dialog limitation remains; review physical/PDF printing in a normal browser. No external PDF service added.
- **Foreign-timezone browser emulation not run.** Controlled date tests ran under three process timezones; the actual browser used the host environment. No real-time midnight wait.
- Full assistive-technology audit, production security/concurrency, load/performance and external integrations are outside scope. Basic keyboard/focus and responsive checks are recorded separately, not a claim of comprehensive accessibility certification.
- Vite emits an advisory for the minified main JS chunk exceeding 500 kB (approximately 531 kB, 148 kB gzip). Build succeeds; no performance/load-testing expansion was undertaken.
- Browser-only storage/simulated profiles, dated source inventory and approximate graphical boundaries retain their documented limitations. No real payment collection or accepted-schedule amendment.

No material D05 core-workflow or preservation blocker remains. Archive/checksum identifies D05-R01 because no Git repository was present. Stop for review; no D06 implementation or deployment.
