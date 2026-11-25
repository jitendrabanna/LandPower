# Radiant Terra — implementation handoffs

**Latest user-authorised follow-up: DB-R01.** Both staff and customer sign-in, PostgreSQL customer/project/plot records, mandatory Aadhaar and optional PAN, masked identity responses and transactional reservations are implemented. See [database handoff](SERVER-BOOKING-HANDOFF.md) for actual results, commands, screenshots and remaining production/migration boundaries. The D13 readiness statements below describe the earlier demo deliveries, not production approval of this database extension.

**Latest follow-up: D13-R02 · 25 November 2026 IST.** Brighter SVG layout colours, matching colour key, clearer labels/boundaries, and a narrow section-10 revision-limit repair. Lint, TypeScript, build and **608/608 tests passed**. Desktop/mobile and 500% zoom were visually verified. See [R02 evidence](verification/d13-r02-review.md), `CHECKPOINT-D13-R02.json` and `D:\Radiant Terra\radiant-terra-D13-R02.zip`. R01 below records the original full module handoff; its archive remains unchanged. No further module was implemented.

**D13-R01 · 25 November 2026 IST.** D13 sections 1–15 are implemented in the existing application. Core Administration workflows, access-change protection and source preservation are verified. No material blocker remains for this demo increment. Stop after D13 for review and explicit approval before any further module; this does not declare every planned platform capability complete.

Client: **Radiant** · Developer: **Inoficia** · Internal project: **M_Inoficia_RL** · Package: **radiant-terra-demo**.  
**Radiant Terra** · **Real Estate & Communities** · **Your next chapter starts here.**  
**Designed & developed by Inoficia.**

## Runnable delivery

Project: `D:\Radiant Terra\radiant-terra-demo`. Review archive: `D:\Radiant Terra\radiant-terra-D13-R01.zip`, with adjacent SHA-256 and archive verification JSON. There is no Git repository in this workspace; **CHECKPOINT-D13-R01.json** supplies exact per-file SHA-256 identity rather than an invented commit hash. Earlier D12 archive/manifest and [HANDOFF-D12.md](HANDOFF-D12.md) remain intact.

```powershell
cd 'D:\Radiant Terra\radiant-terra-demo'
npm ci
npm run dev
```

Open **http://127.0.0.1:5183/**. Dependencies are already installed in this working folder; use `npm ci` after extraction or for a clean install. `Start-Radiant-Terra.cmd` starts the same local server. Requires Node 24.12+; verified with Node 24.18.0/npm 11.16.0. Production: `npm run build`; `npm run preview -- --host 127.0.0.1 --port 5184`. The unrelated app on 5173 was not touched.

## What changed

- Administration has Team Access, Shared Settings and its own successful-change history. The compact staff editor changes only existing names, fixed role and Active status; one save commits all changed fields. The read-only matrix explains departmental versus Development/IT ownership.
- One canonical staff registry now drives active selection, current labels, landing views and service authorization. Record revisions protect edits; access revisions prevent old callbacks from surviving role/status ABA. Self-lockout and latest-roster last-active-administrator safeguards run in services.
- Protected reads, mutations, replay/recovery, D11 snapshots/exports, D12 previews and final print preparation recheck current access. Revocation closes private state and requires deliberate fresh selection. Name-only edits preserve access and update new action-time labels.
- One contact singleton stores nullable email, phone and hours together. Its public-only reader distinguishes READY/EMPTY/UNAVAILABLE. One plain-text panel sits after global FAQs/before the footer; clears persist. Contacts have no transmission, routing or payment meaning and do not enter D12 payloads or accepted documents.
- Independent Success/Failure applies only to eligible changed D13 saves. Durable outcomes, exact replay, scoped recovery, latest-state patches and real storage-error handling prevent optimistic access/contact changes or duplicate events. Historical replay never overwrites newer values.
- Additive migration preserves earlier IDs/evidence and compatible D13 edits. Reset uses fresh original seeds, restores null contact defaults and invalidates old generations. Original namespace/dependencies/lockfile/commands remain.

## Necessary integration repairs

The actual D01–D12 foundation was present: 467/467 D12 checkpoint files matched and baseline checks passed. Current staff authorization had been tied to original seed IDs/mode copies. D13 required replacing those assumptions in source services with current registry resolution, using current stable actors in existing forms, and allowing recorded historical actor snapshots to survive a rename/reassignment. Legacy module profile fields remain compatibility metadata, not a second current authority. Sales plan-choice reads now distinguish permitted Customer/Sales use. Existing protected print paths gained a final current-context guard. Earlier tests that directly fabricated a staff mode were changed to use the real profile transition.

No accepted prices, plans, ownership, receipts, document decisions, consent, registration, allocation or business history needed invented corrections. Earlier ID-only actor records are labelled as missing historical name/role evidence, never backfilled from today's directory.

## Actual verification

| Check | Result |
| --- | --- |
| D12 baseline | **572 passed**, lint/TypeScript/build passed; no pre-existing failure |
| D13 focused automated tests | **34 passed**, 0 failed/skipped/cancelled |
| Full final regression | **606 passed**, 0 failed/skipped/cancelled |
| ESLint | **Pass**, zero warnings/errors |
| TypeScript | **Pass** |
| Vite production build | **Pass**; existing large-chunk advisory remains |
| 46-check acceptance report | **46 Pass, 0 Fail, 0 Blocked, 0 Not run** within the specified demo checks |
| Browser | Desktop and 390×844 forms, current-role navigation, denial, inactive selection, self-lockout, failures/retries, clears, contact placement, history, keyboard/dirty edits and reload checked |
| Final browser console | No error entries returned after final reload/workflow |

Evidence: [final check output](verification/d13-final-check.txt), [focused output](verification/d13-focused-check.txt), [46-check report](ACCEPTANCE-D13.md), [browser record](verification/d13-browser.md), [baseline](D13-BASELINE.md). Controlled async/clock sequences cover access ABA, stale scope, committed-response suppression, target conflicts, duplicate clicks, lost responses, before-save failures, migration and reset. A populated normal-service fixture verifies two D07 receipts, bank sanction/disbursement, acknowledged D09 handover, closed D10 support and corrected D12 publication remain byte-equivalent in source structures; D11 report rows stay identical after D13 changes.

Screenshots: [Team Access and matrix](verification/d13-team-access.jpg), [mobile settings](verification/d13-settings-mobile.jpg), [public contact panel](verification/d13-public-contact.jpg). The local preview remains available. Its seven genuine successful D13 history entries reflect the walkthrough; Finance was restored to its original name/role/Active status. Current fictional email/hours remain for review, with phone intentionally cleared. Prior browser evidence was not reset.

## Short review walkthrough

1. Open the public site: existing browsing/CMS/branding remain, followed by one current Contact information panel. A clean/reset dataset shows truthful not-configured text.
2. Select Administration; inspect Team Access, matrix and its three tabs. Rename a non-administrator and observe unchanged stable ID/history.
3. Reassign the profile, select it freshly, verify the new role landing and denied former workspace, then restore it. Deactivate/reactivate and compare active selector choices; controlled tests show old work cannot revive.
4. Save fictional contact fields, inspect public values without CMS publication and clear a field. Set D13 Failure for a changed field: input stays and public values remain previous; a deliberate new save succeeds.
5. Exercise a failed staff save and self-lockout rejection. Inspect successful-only Administration History and original outcome recovery. Run isolated tests for competing administrators, malformed state, migration/reset and full source preservation.

Full ten-step [walkthrough](WALKTHROUGH-D13.md); [README](README.md) covers the fixed matrix, canonical source, revisions, revocation/recovery, history policy, field limits/placement, public semantics, migration/reset and maintenance locations.

## Limits and explicitly unrun work

This is a **local simulated-profile/browser-storage demonstration**, not production authentication, server authorization, tamper resistance, privacy/financial certification or cross-device transaction infrastructure. Existing storage events and optional Web Locks are retained; concurrent races were controlled service/store sequences, not a production multi-user certification. A second tab verified durable public values after a failure; comprehensive concurrent multi-tab authoring was not tested.

Native OS printing, physical devices and exhaustive screen-reader/assistive-technology testing were not run. Final permission checks for print/export were automated; keyboard/basic focus and narrow layout were reviewed. No live integrations, external messages, deployment, legal/security certification or performance benchmarking were attempted. The pre-existing Vite bundle advisory remains (main JS 1,017.19 kB / gzip 275.45 kB); no unrelated build redesign was added.

D13 - Ready for review
