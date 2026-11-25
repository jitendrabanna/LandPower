# D07 review walkthrough

Checkpoint **D07-R01**, 24 November 2026 IST. Land Power · Real Estate & Constructions. Your next chapter starts here. Internal project M_Inoficia_RL; original client/project Radiant / Radiant Terra. Designed & developed by Inoficia.

Start in PowerShell:

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Open http://localhost:5183/. If already running, open that URL directly. Fresh extracted source requires `npm ci` first. Do not reset saved review records unless you intentionally want to clear them.

1. **Finance.** Demo Controls → Enter Finance Team (Demo). Inspect Payment Plans and the fictional 50/50 default. Open **Collections** beside it. Existing confirmed purchases appear; an empty demo explains how to begin.
2. **Ordinary booking.** View customer site. Select Aarav Demo and an Available plot, for example River Oaks plot 12 if still available. Book Plot → review accepted price, ₹50,000 deposit and plan → Confirm Demo Booking. No enquiry, quotation or document step is required. My Purchase shows the original booking receipt, two accepted dates, remaining balance and D06 checklist case.
3. **First collection.** In Payment schedule & collections, select **Pay next instalment**. Review the loaded property, row, saved due date and full residual. Confirm demo instalment payment. Success updates totals and offers View receipt. No next payment starts automatically.
4. **Receipt and recovery.** View the saved Demo Instalment Receipt; use Print demo receipt for browser printing if desired. Return to My Purchase. If the success panel was left via receipt navigation, Check this attempt restores that original result; Done clears only its recovery handle. Payment history retains the receipt. Refreshing while that handle exists behaves the same way.
5. **Finance inspection.** Enter Finance and open Collections. Select the same purchase. Amounts match the customer view, including the separately counted booking payment. Expand Payment history and receipts. Finance has no Pay or Mark paid action.
6. **Failure.** Return to Aarav's My Purchase. In Demo Controls set **Next instalment payment → Failure**. Review and confirm the next row. It shows Failed — not collected. Collected/outstanding totals stay unchanged, and no receipt is offered for the failed attempt.
7. **Explicit retry.** Select **Try again · review current terms**, then confirm the newly reviewed request. One new successful collection appears. The failed attempt stays in history. Independent booking/configuration/document controls are not consumed.
8. **Early payment and preservation.** Paying the next row before its saved date is allowed and labelled Not yet due. The original receipt retains its Balance immediately after this payment even after final settlement. Any already-shared D06 summary retains its Balance at booking and acknowledgement. Loan, registration and document readiness remain separate.
9. **Special cases.** Existing positive-balance unscheduled purchases show Payment schedule not configured and unknown dues, without payment controls. Zero balances show no instalments required. These states and one-paise/partial-evidence cases are demonstrated by controlled fixtures, not fabricated records inserted into your dataset.
10. **Evidence.** Open ACCEPTANCE-D07.md and verification/d07-check.txt. Tests cover exact amounts, IST dates, concurrent/duplicate IDs, uncertain write recovery, owner/parent permissions, replay, migration and reset. Screenshots are verification/d07-collections-desktop.jpg, d07-collections-mobile.jpg, d07-receipt.jpg and d07-receipt-mobile.jpg.

Stop after D07. D08 requires the user's explicit approval.
