# D13 acceptance — D13-R01

**R02 follow-up:** all 608 automated tests, lint, TypeScript and build pass after the visual update and revision-limit repair. The two new boundary checks prove invalid increments consume neither scenario and name-only saves do not increment access revision. [R02 evidence](verification/d13-r02-review.md). The original 46-check mapping and R01 manual observations below are preserved; manual Administration walkthroughs were not repeated for this small repair.

**25 November 2026 IST.** Results are for this local simulated-profile application, not production identity/security certification. **46 Pass, 0 Fail, 0 Blocked, 0 Not run among the acceptance checks below.** Supporting tests are scenario-based and do not map one-to-one to checklist rows.

Baseline: **572/572** tests plus lint/TypeScript/build passed. Final: **606/606** tests, including **34 focused D13 tests**, lint/TypeScript/build passed. See [full output](verification/d13-final-check.txt), [focused output](verification/d13-focused-check.txt), [browser observations](verification/d13-browser.md) and [baseline](D13-BASELINE.md).

D = `tests/administration.test.ts`; S = `tests/administration-services.test.ts`; P = `tests/administration-preservation.test.ts`. Controlled storage errors, races, corrupt data and reset use isolated Memory adapters and the existing injected clock, not runtime shortcuts or contradictions seeded into the app.

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Foundation inspected | **Pass** | D13-BASELINE.md; 467/467 D12 manifest files matched; baseline 572 tests/lint/build passed. |
| 2 | Brand and existing labels | **Pass** | Browser public/staff views retain exact brand, descriptor, tagline, developer credit and Demo badge; existing baseline brand tests pass. |
| 3 | Current-role landing and sections | **Pass** | Browser: Administration opens Team Access; finance-team reassigned to Sales opens Enquiries; old #finance route denied; three Administration tabs. |
| 4 | Administration scope only | **Pass** | administration-services: D02/D03/D04/D05/D06/D07/D08/D09/Support/CMS/Management reads denied. |
| 5 | Fixed role matrix | **Pass** | administration: eight roles/capabilities; reassigned service-read tests; existing Finance/Sales/Documentation/Marketing domain tests. |
| 6 | Existing staff only and field allowlist | **Pass** | administration: customer/unknown targets, role arrays, unknown roles, permissions/extra fields and invalid types reject; extra envelope service test. |
| 7 | Atomic compound edits | **Pass** | administration: compound name/role/status save increments revisions once; invalid values preserve full state. |
| 8 | Name-only identity/preservation | **Pass** | Stable ID/access revision checks; delayed Inventory write records latest name; populated earlier source evidence unchanged. |
| 9 | Canonical effective role | **Pass** | Reassigned Inventory/Marketing writes and five department reads use stable current actor; browser Sales landing/denied Finance. |
| 10 | Inactive selection/restoration denied | **Pass** | Selector/service tests; browser inactive Finance omitted and directory permits reactivation. |
| 11 | Self-lockout | **Pass** | Self-rename history test; direct self-deactivation/demotion rejects; browser self-deactivation error. |
| 12 | Last active administrator | **Pass** | Serialized competing administrator fixture preserves one active authorized administrator; latest-roster invariant checked in commit. |
| 13 | Unstaffed department/no replacement | **Pass** | Reassignment empties Finance, repeat read/migration retains empty role; browser selector displays two Sales choices and no Finance. |
| 14 | Forged authority rejected | **Pass** | Forged mode, actor/target, stale access and unknown fields tests; canonical guard on protected services. |
| 15 | One truthful successful event | **Pass** | Compound and self-rename tests verify exact before/after, pre-change actor and actual controlled time; browser seven successful events only. |
| 16 | Historical identity remains frozen | **Pass** | Reassigned actor snapshots survive decoder reload; ID-only old views use Historical name/role not recorded; populated preservation fixture. |
| 17 | Protected reads/writes/history/recovery/export/print | **Pass** | Shared runtime guards; direct service denial tests; D11 snapshot/export and final print-context invalidation; D12 review guard. |
| 18 | Deactivate/reactivate ABA | **Pass** | Controlled delayed Finance read and Inventory write reject even after restoration; access revision advances. |
| 19 | Role ABA versus name-only edit | **Pass** | Controlled role ABA cancels old read/write; name-only pending read/write succeeds under same access revision. |
| 20 | Clear revoked private state | **Pass** | D11 accepted snapshot/prepared export rejected; D12 session closes/review invalidated; shell unmounts protected state on access change. |
| 21 | Commit before revocation retained | **Pass** | Controlled async response after commit/revocation suppressed; original durable event remains; fresh recovery fixture. |
| 22 | Unaffected actors/customer/public independence | **Pass** | Unrelated staff edit leaves pending Finance read valid; public contacts work in revoked context; source owner snapshots unchanged. |
| 23 | Contact validation | **Pass** | Boundary/type/extra/control tests; whitespace-to-null, email/phone rules; browser inert text and no links. |
| 24 | Three-field atomic settings save | **Pass** | One settings revision/event; direct/domain and browser coherent public values. |
| 25 | Clears survive reload/migration | **Pass** | One/all-null tests, repeat migration; browser phone cleared then fresh public page shows no phone row. |
| 26 | Single correctly placed contact panel | **Pass** | DOM evidence: FAQ, Contact information, FOOTER; one panel, zero contact links. |
| 27 | Minimal public DTO | **Pass** | Exact allowed-key assertion; generic public dataset excludes registry/settings/history; no past values or actor metadata. |
| 28 | Unavailable versus empty | **Pass** | Malformed/missing upgraded settings and controlled storage read failure yield UNAVAILABLE; original data preserved and catalogue unchanged. |
| 29 | Independent D12 review/publication | **Pass** | Saved CMS review survives contact edit; publish/replay retains latest contacts; browser contact changes required no CMS publication. |
| 30 | Contact source preservation | **Pass** | Populated D01–D12 fixture before/after deep equality: accepted transactions, reviews, bank packets, registration, summaries and contacts. |
| 31 | Scoped conflicts/latest patch | **Pass** | Stale target/settings saves reject; pending latest-state save retains unrelated scenario/source edits. |
| 32 | No-op/read effects | **Pass** | No-op full-state equality, no revision/history/scenario; read-only directory/history and public reads preserve source data. |
| 33 | Independent D13 scenario | **Pass** | Both mutation kinds consume Failure once; rejects/no-op/replay retain it; populated independent D01–D12 controls preserved. |
| 34 | Failed saves preserve access/public values | **Pass** | Domain tests for both targets; browser failed reactivation retains inactive state and failed contact edit leaves previous public hours. |
| 35 | Actual persistence failure | **Pass** | Throw-before-save tests show no optimistic contact/access/event; persist-then-throw yields uncertain and same-ID recovery. |
| 36 | Duplicate/lost response | **Pass** | Same in-flight promise; exactly one event; reloaded store recovers original request/handle without a second commit. |
| 37 | Historical success replay | **Pass** | Old staff/settings results retain original time/reference and never reinstall older values; browser UI reloads canonical state. |
| 38 | Failure replay/conflicting ID/retry | **Pass** | Known failure returns original result without consumption; changed payload conflicts; explicit fresh IDs can succeed. |
| 39 | Fresh current recovery authority | **Pass** | Inactive/former context cannot read outcome; restored authorized context recovers original request with new guards. |
| 40 | View/profile/reset invalidation | **Pass** | Controlled editor exit/re-entry, target scope, profile ABA and reset reject delayed work; browser dirty navigation explicit. |
| 41 | Public response ordering | **Pass** | Public reader captures latest durable data after delay; reset returns old-generation unavailable rejected by component; component sequence/revision envelope gates render. |
| 42 | Conservative first migration | **Pass** | Supported historical name preserved; only missing canonical/admin/contact structures added, no fabricated history; D01–D12 records equal. |
| 43 | Idempotent repeat migration | **Pass** | Inactive/reassigned roles, administrator identity and null contacts preserved across repeated reads; upgraded missing registry fails closed. |
| 44 | Fresh-seed reset and invalidation | **Pass** | Reset restores original active seeds/null contacts; old generations/handles invalidated; existing D11/D12/reset suites plus D13 isolated tests. |
| 45 | Populated preservation/report populations | **Pass** | administration-preservation builds normal D01–D12 evidence, including two collection receipts, bank sanction/disbursement, acknowledged handover, closed support and CMS correction; deactivates seven authors; deep source/report equality passes. |
| 46 | Usable handoff and verification | **Pass** | Desktop/390px browser review, labelled keyboard controls/dirty prompts, screenshots and local preview; final build/lint/606 tests and documented limitations. |

## Explicitly unrun / limitations

- No production authentication, penetration/security certification, live bank/payment/government messaging, deployment or cross-device verification was attempted; these are outside scope.
- Native OS printer dialogs/output, physical mobile devices and exhaustive screen-reader/assistive-technology audits were not run. Final protected print/download guards were tested; desktop and 390px keyboard/basic focus were reviewed in the in-app browser.
- Competing edits, storage failures and access-change races were controlled service/store sequences. A second browser tab was used to inspect durable public contact values after a failed save; this is not a claim of comprehensive concurrent multi-tab authoring certification. Existing storage events/Web Locks are preserved.
- Vite's pre-existing 500 kB advisory remains: final main JS 1,017.19 kB, gzip 275.45 kB. Build succeeds; performance benchmarking and unrelated splitting were outside this increment.
- Browser review retains seven genuine successful D13 events and the fictional current email/hours, with phone intentionally null. Finance was restored to its original name/role/Active status. Reset was exercised only on isolated fixtures, preserving prior browser evidence.

No material blocker remains for the defined D13 demo review. Stop before any further module.

Designed & developed by Inoficia.
