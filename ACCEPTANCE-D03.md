# Radiant Terra — D03 acceptance results

**D03 - Ready for review**  
Checkpoint: **D03-R01** · 23 November 2026  
Client: Radiant · Developer: Inoficia · Internal project identifier: M_Inoficia_RL  
Real Estate & Communities · Your next chapter starts here.

Designed & developed by Inoficia.

## Actual command results

The actual D02-R02 foundation was inspected before extending it. Baseline: 98 tests, ESLint, TypeScript and Vite build passed; local server returned HTTP 200. See [D03-BASELINE.md](D03-BASELINE.md) and [baseline output](verification/d03-baseline.txt).

Final `npm run check` completed with exit code 0:

| Check | Actual result |
| --- | --- |
| npm run lint | Passed; ESLint with --max-warnings 0 |
| npm test | 130 passed, 0 failed, 0 skipped, 0 cancelled |
| TypeScript | tsc --noEmit passed within build |
| npm run build | Passed; Vite 8.3.8, 66 modules |
| Local running application | Browser verified on localhost:5183 and isolated QA origin 127.0.0.1:5183 |
| Browser console | No captured errors/warnings during the D03 walkthrough |

The final suite contains 98 existing regression checks and 32 new marketing checks. Four accidentally duplicated test registrations were removed before the final run; the final evidence reports 130 distinct tests. Exact output: [verification/d03-check.txt](verification/d03-check.txt).

No dependencies were added or upgraded. Node 24.18.0 / npm 11.16.0 were used. Existing package-lock.json is retained.

## Acceptance matrix

“Controlled” means an automated domain/persistence/mock-service sequence, including deterministic delayed-operation races. “Browser” means exercised through the rendered UI, not inferred from source.

| # | Requirement | Result and evidence |
| --- | --- | --- |
| 1 | D01 customer regression | Passed — existing automated booking/failure/idempotency/ownership/persistence checks. Browser failed payment then successful retry produced one purchase/receipt; Aarav/Meera isolation and separate loan/registration states verified. Native print output is excluded below. |
| 2 | D02 inventory regression | Passed — all existing inventory tests plus cross-module pricing/coverage check. Browser booked plot opened read-only in Inventory with its accepted 7% price. Mortgage bank entry and INR 6,500 baseline are retained. |
| 3 | Migration and repeat loading | Passed — representative D02 saved data includes edited inventory, reason/history and accepted booking with original legacy offer reference. Repeated loading preserved bytes/amounts/references without a second migration. Separate customized venture discounts preserved. Existing localhost catalogue rendered after additive migration. |
| 4 | Role boundaries | Passed — direct service reads/mutations deny wrong roles and actors; allowed fields checked. Browser Marketing, Inventory and customer entry/return and ownership verified. |
| 5 | Incomplete draft and preview | Passed — browser saved a title-only/incomplete draft, then selected plot/discount and previewed without changing live pricing. Controlled checks cover missing fields and side effects. |
| 6 | Invalid values/targets/transitions | Passed — controlled checks reject invalid percentages/precision, lengths, IDs, duplicate/foreign/missing targets, new allocated targets and invalid lifecycle changes without partial mutation. |
| 7 | Activation completeness/availability | Passed — controlled complete validation and at least one Available unallocated target. Browser missing-requirement messages and successful activation exercised. |
| 8 | Lifecycle/read-only behaviour | Passed — browser Draft → Active → Paused → Active → Ended; terminal confirmation shown. Controlled Paused → Ended and invalid restart/edit paths. Active/Ended controls read-only. |
| 9 | Overlap/disjoint offers | Passed — browser conflict identified campaign name and plot 12. Controlled overlap includes Held/Restricted, paused resume rechecks overlap, disjoint Active campaigns coexist. |
| 10 | Explicit targets/counts | Passed — controlled explicit IDs, no wildcard, zero-availability Active state retained, release restores offer coverage. Browser counts moved from 1 Available to 0 after booking; mobile counts visible. |
| 11 | Applicable customer offers | Passed — browser targeted plot 12 at 5% and untargeted plot 11 at zero discount. Controlled resolver/counts tests plus shared customer/Inventory calculation paths. Draft/Paused/Ended are not live. |
| 12 | Pause/End removes discount | Passed — browser Pause changed plot 12 from INR 13,35,000 to INR 14,00,000 before resuming at 7%. Controlled legacy-array mutation cannot restore a fallback discount. |
| 13 | Shared exact pricing | Passed — base-only rounding, paise precision, premium exclusion, positive/representable amounts and INR 50,000 cap tested. Browser preview, current quote and accepted totals agreed. |
| 14 | Materially stale quote | Passed — controlled campaign activation/pause/end/resume terms invalidate old quote without payment, receipt, events or scenario consumption. Unrelated draft edits leave quote identity valid. |
| 15 | Accepted snapshots/replay after End | Passed — controlled original request replay through the async service after End returns the original purchase. Changed request contents conflict. Browser receipt retained 7%, INR 13,09,000 accepted and INR 12,59,000 balance after End. |
| 16 | Duplicate/failure handling | Passed — controlled concurrent duplicates, replay after later transitions, save/activation/resume simulated failure and uncertain storage acknowledgement. Browser failed title save retained its draft; retry added one successful history entry. |
| 17 | Latest-state race checks | Passed — controlled competing activations allow only one overlapping campaign; activation rejects a newly allocated target after booking. All shared mutation commits validate latest state synchronously. |
| 18 | Context/reset/storage | Passed — controlled role-away-and-back, customer change, unseen persisted context/reset and delayed read/save cancellation. Browser refresh retained campaigns/history; confirmed reset on the isolated QA origin restored two 2% campaigns and cleared QA transactions. Unreadable data tests retain original bytes. |
| 19 | Responsive/keyboard/error states | Passed within tested sizes — 1280×900 desktop and 390×844 mobile. Keyboard Tab, visible focus, Escape/focus return, dirty-close/role/venture prompts, retained stale draft, Reload latest, empty preview, loading/failure/read-only states exercised. Two-tab stale editor could not overwrite the newer record; when it became Active the reload was read-only. |
| 20 | Branding | Passed — shared constants/doc checks and browser verification of Radiant Terra, descriptor/tagline/credit, My Account, Workspace, Campaigns title and separate Demo / Simulated badge. Receipt and footer credit retained. |

## Observed short walkthrough

On the isolated QA origin:

1. Converted campaigns: River Oaks Community Preview, 2%, 102 targets / 83 Available; Meadows 2%, 17 / 14.
2. Paused River Oaks sample offer, saved an incomplete new draft, targeted plot 12 and activated 5%. Preview and customer price INR 13,35,000; untargeted plot 11 INR 13,00,000.
3. Paused and observed INR 14,00,000 for plot 12; resumed at 7% and observed INR 13,09,000.
4. A second campaign on plot 12 failed with the conflicting campaign name and plot number.
5. Failed marketing save retained its changed title. Retry succeeded; grouped history showed one title-change event. Refresh retained it.
6. Failed customer payment created no purchase; a deliberate retry created RT-D01-0001 / PAY-DEMO-0001 / RCT-DEMO-0001. Paid INR 50,000, remaining INR 12,59,000; Loan Pending (Demo Bank A), Registration Not started.
7. Ended the campaign. My Purchase and receipt retained 7% and accepted amounts. Meera could not access Aarav's receipt and had an empty account. Inventory showed the booked plot read-only.
8. Two-tab stale edit was rejected. Reload latest displayed the saved record and retained the unsaved draft separately; an Active latest record had no draft resubmit control.
9. Mobile 5.25% preview for plot 11 displayed INR 12,31,750 sale / INR 11,81,750 balance. Drawer measured no horizontal overflow; target counts and action buttons were visible. Dirty venture change confirmed and cleared incompatible targets.
10. Confirmed Reset Demo restored the D03 seeds on the isolated QA origin only. The user's localhost origin was not reset. Its existing saved venture wording and INR 6,500 pricing remained visible on the final check.

## Evidence and review files

- [Desktop campaign editor](verification/d03-campaign-editor.jpg)
- [Mobile price preview](verification/d03-mobile-preview.jpg)
- [Restored campaign list](verification/d03-campaign-list.jpg)
- [Accepted receipt viewport](verification/d03-accepted-receipt.jpg)
- [Existing localhost customer view](verification/d03-localhost-customer.jpg)
- [Few-minute walkthrough](WALKTHROUGH-D03.md)
- [Startup and user guide](README.md)
- [Technical notes and prerequisite repairs](TECHNICAL.md)

Screenshots show QA data captured during verification, not changes to the user's saved localhost catalogue. QA records were cleared through the application's confirmed reset after evidence capture.

## Limitations and unrun checks

- **Native Print/PDF output was not verified.** The receipt screen, accepted values, ownership guard and Print control were verified; no printer job or exported PDF is claimed.
- Desktop/mobile checks used the available Chromium in-app browser. Real devices, Safari/Firefox and a full assistive-technology audit were not run.
- D03 production bundle was built successfully; the complete D03 journey was exercised on the Vite dev server, not repeated against npm run preview.
- Fresh-machine npm ci was not rerun; existing installed dependencies and the unchanged lockfile were used.
- Browser-only storage/roles are simulated. No production authentication, cross-device sharing or production-safe multi-tab isolation is claimed. Native same-origin tabs share role context.
- Existing River Oaks map is traced from the supplied photograph. Boundaries/facing are approximate and plot 142's small edge needs the original plan. Demo dimensions/prices do not establish a verified survey or live availability feed.
- No external integrations, hosting or D04 work were performed.

No material D03 core-workflow blocker remains. D03 stops for review, repairs if requested, and explicit approval before D04.

Designed & developed by Inoficia.
