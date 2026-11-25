# Radiant Terra — D02-R02

**D02 - Ready for review** · 23 November 2026  
Client: Radiant · Developer: Inoficia · Internal project identifier: M_Inoficia_RL  
Real Estate & Communities · Your next chapter starts here.

Designed & developed by Inoficia.

## Requested changes

1. Change every River Oaks Phase-II catalogue plot from INR 18,000 to **INR 6,500 per square yard**.
2. Add **bank name and availability entry for mortgage plots**, as clarified by the client.

The saved catalogue updates once on load without Reset Demo. All 143 River Oaks plots use the corrected rate. Existing accepted bookings/receipts retain their original amounts and details; premiums, offers, customer ownership, history and Meadows prices are preserved. A migration marker prevents later individual staff edits from being repeatedly reset to 6,500.

For plot 12 (200 sq yd, existing INR 1,00,000 premium): base **₹13,00,000**, 2% base-only discount **₹26,000**, total **₹13,74,000**, demo booking **₹50,000**, balance **₹13,24,000**. A 200 sq yd plot with no premium totals **₹12,74,000**.

## Enter bank information

Open [localhost:5183](http://localhost:5183/) → **Demo Controls → Enter Inventory Team (Demo)** → River Oaks → select a mortgage plot such as **125**.

In **Mortgage bank details**, enter **Mortgage bank name** and select **Bank release status**:

- **Not released:** sets Restricted; customer booking is unavailable.
- **Released:** requires bank name and a change reason, and sets Available. Staff may still choose Held/Restricted for another inventory reason.

Save changes once. The bank record, availability and one grouped history entry persist together. Bank information remains editable after release until the plot is allocated. Booked/Sold plots remain read-only. This is a manual demo record; no bank is contacted or release independently verified. Customer loan assistance remains the separate existing D01 workflow.

## Actual verification

- **npm run check:** 98 tests passed, zero failed/skipped/cancelled; lint with zero warnings; TypeScript and Vite production build passed (59 modules). Full output: verification/d02-r02-check.txt.
- New tests cover every seeded/reset River Oaks rate, migration of an INR 18,000 accepted booking, unchanged accepted snapshots/ownership/history, repeat loading without another write, later individual overrides, and stale quote/editor rejection.
- Mortgage tests cover name validation, required bank/reason, failure/retry without partial writes, release/restriction counts, an inconsistent Available flag, stale booking attempts and allocated-record protection.
- Browser Workspace rendered **143 rows with a single rate value ₹6,500**. The existing localhost customer page showed plot 12 at ₹13,74,000 without a data reset.
- Browser on a separate QA origin entered “Demo Review Bank” for plot 125. Release without a reason failed with the draft retained. Adding a reason saved Available and enabled customer booking. Setting Not released with a reason restored Mortgage · Restricted and disabled booking.
- Bank name/release status persisted after refresh; grouped history recorded the saves. At 390 px width the bank drawer had no horizontal overflow. Inspected browser console had no warnings/errors.
- QA-only records were reset afterwards. The user's localhost origin was not reset. Port 5183 remains available; Msol's 5173 is untouched.

Native Print/PDF output remains the previously disclosed unverified check. The full D02-R01 evidence in ACCEPTANCE-D02.md remains historical; its old example prices are not current catalogue prices. No D03 scope was added.

## Files

- Source: D:\Radiant Terra\radiant-terra-demo
- Review archive: D:\Radiant Terra\radiant-terra-demo-D02-R02.zip (with matching .sha256)
- [Desktop bank form](verification/d02-r02-bank-entry.jpg)
- [Mobile bank form and rate](verification/d02-r02-bank-mobile.jpg)

Startup: run `npm run dev` in the project directory, then open http://localhost:5183/. For a fresh archive extraction, run `npm ci` first. The existing review server is left running.

Designed & developed by Inoficia.
