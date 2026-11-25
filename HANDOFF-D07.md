# Land Power — D07 handoff

**D07 - Ready for review · D07-R01 · 24 November 2026 IST**

Client: Land Power (original client/project: Radiant / Radiant Terra). Developer: Inoficia. Internal project: **M_Inoficia_RL**. Package: **radiant-terra-demo**. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Run and review

Working preview: http://localhost:5183/ . Port 5173 remains untouched.

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

If already running, open the URL. Fresh extraction requires `npm ci` first. Start-Radiant-Terra.cmd also starts the app. Verified Node 24.18.0/npm 11.16.0. Existing `npm run check` runs lint, tests, TypeScript and build; `npm run preview` serves built output on port 4183.

## Completed

Finance now has **Collections** beside Payment Plans: searchable purchases, accepted schedules, evidence-based balances, failed-attempt history and read-only receipts. Customers use **Pay next instalment** for one exact full residual, with early payment supported and no amount editing or automatic next charge.

Successful outcomes coherently persist terminal attempt, payment, allocation, immutable Demo Instalment Receipt and public event. Definitive failures persist only a Failed — not collected attempt. Stable request replay, owner-scoped refresh recovery, profile/reset protection, exact row/amount validation and an independent instalment scenario protect retries. The original booking deposit is counted once. Missing, zero and inconsistent financial states remain distinct.

Shared calculations and accepted snapshots are preserved. D01 direct booking/receipt, D02 inventory, D03 offers, D04 enquiries/quotations, D05 plans/schedules and D06 cases/summaries/acknowledgements remain intact. The user-approved Land Power brand and exact Inoficia credit are retained. No new dependency/backend or live integration was added.

Prerequisite repair: a date-sensitive older marketing replay test used a wall-clock plan preview with a fixed service clock. It now uses one controlled clock and asserts the initial booking succeeded. Production date validation was not weakened. UI verification also refined preview-loading wording and retained the explicit next-due summary.

## Verification

- Baseline initially **251/252** tests, one fixture failure; after repair **252/252**, lint/typecheck/build passed.
- Final **280/280 tests passed** (252 regression + 28 D07), zero failed/skipped/cancelled; lint, TypeScript and production build passed. Full output: verification/d07-check.txt.
- Browser passed ordinary booking/case setup, instalment success, failure/new-attempt retry, exact settlement, old receipt preservation, refresh recovery, Finance read-only access, owner denial, mobile and keyboard focus return.
- Controlled tests cover deterministic money/IST fixtures, tiny/zero/missing/partial cases, corruption, races, duplicate/changed IDs, lost-write acknowledgement, precommit storage failure, permissions, migration, preservation and reset.
- Unrun: actual printer/PDF output, a separately configured foreign-timezone browser, exhaustive assistive-technology tests and full repeats of older browser walkthroughs. Saved print views/access checks and controlled IST tests passed.
- Build succeeds with the inherited >500 kB advisory; main JS 625.61 kB / 171.12 kB gzip. No material blocker remains.

## Files and checkpoint

- [WALKTHROUGH-D07.md](WALKTHROUGH-D07.md): short customer/Finance review.
- [ACCEPTANCE-D07.md](ACCEPTANCE-D07.md): all 28 points mapped to actual evidence and limitations.
- [README.md](README.md) and [TECHNICAL-D07.md](TECHNICAL-D07.md): rules, permissions, financial projection, retry/recovery and migration.
- [verification/d07-browser-check.md](verification/d07-browser-check.md): browser evidence with screenshots.
- Archive: `D:\Radiant Terra\land-power-D07-R01.zip`; adjacent `.zip.sha256` identifies the exact package. Source, lockfile, tests, build, documentation and evidence are included; node_modules and development/server logs are excluded. Every archive entry is compared to its source bytes.
- There is no Git repository; **D07-R01** is the precise source/archive checkpoint. Prior D06 archive is unchanged.

This remains a single-browser simulated application, not authentication, a bank gateway, reconciliation or production-safe multi-tab/cross-device financial coordination. No real payment, messaging, bank or government service is contacted. QA used an isolated 127.0.0.1 origin and did not reset the user's localhost records.

Stop after D07. D08 requires the user's explicit approval.

D07 - Ready for review
