# D11 review walkthrough

Use the existing fictional saved data at http://127.0.0.1:5183/ . For a fresh browser, create a normal customer booking and any desired instalment collection through the existing services; reporting never seeds transactions.

1. Open Demo Controls → **Management Team (Demo)**. Compare All ventures and one venture. Inspect the four cards, each metric's coverage and **Snapshot captured at**.
2. Select **Inventory**. Compare a seeded Booked plot, a genuine Available plot and the saved allocated plot. Recorded status and bookability are separate. Open View for read-only detail. The isolated seven-plot fixture demonstrates an allocated Available conflict without editing live inventory.
3. Open **Purchases & collections**. Inspect accepted sale value, collected, total outstanding and due timing. Expand coverage and reconciliation. Review `verification/d11-numeric-fixture.json`: three purchases, sale INR 15,00,000; verified collected INR 2,90,000 and outstanding INR 9,10,000 with 2/3 coverage; currently due INR 4,75,000 with 1/3 coverage.
4. Use the same report selector for enquiries, purchase progress, banks and Support. Notice different units. A purchase can have current document follow-up while registration/handover/acknowledgement remain recorded. Bank referrals and Support requests do not multiply it.
5. Open Marketing. Compare current campaign configuration, captured acquisition and accepted-offer usage. Controlled source tests show acquisition A / accepted offer B, Unattributed, later valid enquiry linkage and campaign rename/move without historical rewriting.
6. Switch to **Period activity**. Apply an IST Start/End interval and compare original booking confirmations with successful payment events. The fixture's older October booking remains in current balances; its payment is outside November activity. These are not period-end balances.
7. Apply search/status/card filters, choose a stable sort and **Export displayed snapshot**. Inspect metadata, Report data separator, exact header and all matching rows beyond the page limit. INR amounts have two decimals; capture/export times are distinct.
8. In Demo Controls set **Next management refresh = Failure**. Refresh; verify retained figures and old capture time. Change venture within the retained snapshot, then Refresh again for a successful replacement. No earlier scenario is consumed.
9. Review the controlled source-change, permissions, context invalidation and preservation tests. A source change does not update one card in an old snapshot. Exit/re-entry, profile switch and Reset invalidate old snapshot capabilities; Reset tests use isolated data, not your saved review dataset.

Reproduce verification:

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run check
node --test tests/management-*.test.ts
node scripts/verify-d11-fixture.ts
```

See [44-check acceptance](ACCEPTANCE-D11.md), [browser evidence](verification/d11-browser.md) and [handoff](HANDOFF.md). Stop after D11 for review; no further module is included.
