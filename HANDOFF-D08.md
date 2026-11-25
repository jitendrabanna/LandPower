# Land Power — D08 handoff

**D08 - Ready for review · D08-R01 · 24 November 2026 IST**

Sections 1–15 are complete. Core workflows, privacy boundaries, preserved data and the section 15 review sequence are verified. The project is ready for user review; D09 has not begun.

Client: Land Power (original client/project: Radiant / Radiant Terra). Developer: Inoficia. Internal project: **M_Inoficia_RL**. Package: **radiant-terra-demo**. Real Estate & Constructions. Your next chapter starts here.

Designed & developed by Inoficia.

## Run locally

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Open http://localhost:5183/ . If it is already running, open the URL. A fresh extraction requires `npm ci` first. `Start-Radiant-Terra.cmd` also starts the app. Verified Node 24.18.0/npm 11.16.0. `npm run check` runs lint, tests, TypeScript and build. `npm run preview` serves the build on port 4183. Port 5173 remains untouched.

## Implemented

Finance has Bank & Loans beside Payment Plans and Collections. Sales prepares enquiry referrals; customers prepare owned enquiry/purchase referrals. Source context loads automatically. Exact public packet versions, selected fictional samples and initially unchecked customer authorisation protect each disclosure. Finance can send an authorised package, manage public queries, explicitly link a purchase and refresh the simulated bank stage.

Independent HDFC Bank / IDBI Bank Demo routing, strict event correlation/sequence, immutable submitted packets, version-specific grants, withdrawal/send ordering, known-result replay and actor-scoped recovery are implemented. Sanction and cumulative reported disbursement are informational only and never create collections, receipts or balance reductions. The existing storage identity, accepted transactions, schedules, documents and historical Demo Bank A/B assistance remain intact.

Prerequisite repair: the older catalogue service projection now excludes private Documents, collection/recovery and D08 records alongside private Sales data. The store is unchanged; a regression test covers the restriction. My Purchase assistance wording distinguishes original booking interest from later referrals. No dependency, backend, live bank integration or replacement application was added.

## Actual verification

- Baseline: **280 tests**, lint and build passed.
- Final: **311/311 tests passed**, zero failed/skipped/cancelled; ESLint zero warnings, TypeScript and production build passed. This includes one prerequisite regression and 30 focused D08 tests. Full output: [verification/d08-check.txt](verification/d08-check.txt).
- Browser passed source prefill, unchecked authorisation, dirty-edit retention, Finance submission, query failure/retry, saved reload, keyboard focus and a 390 px responsive smoke check.
- Controlled evidence covers material version changes, source/sample ownership, alias conflicts, withdrawal/send ordering, event sequences, exact amounts, concurrent sends/replies, storage uncertainty, historical replay, profile/reset invalidation and D07 preservation.
- Unrun: exhaustive older browser walkthroughs, physical printer/PDF, separate foreign-timezone browser and exhaustive assistive-technology/device checks. Existing controlled IST/regression checks pass. Real banking, legal-consent certification and deployment are outside scope.
- Build succeeds with the inherited chunk-size advisory: main JS 702.80 kB / 190.27 kB gzip. No known material core blocker remains.

## Review and checkpoint

- [WALKTHROUGH-D08.md](WALKTHROUGH-D08.md): concise review of the supplied sections.
- [ACCEPTANCE-D08.md](ACCEPTANCE-D08.md): all 33 section-14 points mapped to evidence, scope and limitations.
- [README.md](README.md), [TECHNICAL-D08.md](TECHNICAL-D08.md), [D08-BASELINE.md](D08-BASELINE.md): rules, foundation and prerequisite repair.
- [verification/d08-browser-check.md](verification/d08-browser-check.md) and [customer screenshot](verification/d08-customer-referral.jpg): observed browser evidence.
- Archive: `D:\Radiant Terra\land-power-D08-R01.zip`; adjacent `.zip.sha256` identifies the precise archive. Source, lockfile, tests, build, documentation and evidence are included; node_modules, server logs and temporary caches are excluded. Each entry is checked against source bytes.
- There is no Git repository. D08-R01 is the source/archive checkpoint; CHECKPOINT-D08-R01.json records file hashes. Prior D07 and D08-RC01 archives remain unchanged; the D07 handoff is preserved as HANDOFF-D07.md. The final source hash manifest excludes the historical RC01 manifest.

This remains a single-browser simulated-role application, without production authentication, cross-device coordination, production-safe multi-tab locking, bank transmission, real document storage or consent certification. QA used the isolated 127.0.0.1 origin and did not reset the user's localhost dataset.

Stop after D08. D09 requires explicit user approval.

D08 - Ready for review
