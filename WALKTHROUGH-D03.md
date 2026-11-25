# Radiant Terra — D03 review walkthrough

Checkpoint D03-R01 · Demo / Simulated

1. Open [localhost:5183](http://localhost:5183/). In Demo Controls, enter **Marketing Team (Demo)**. Inspect Community Preview for River Oaks: initially 2%, Active, 102 explicit targets and 83 Available now. Counts reflect any saved bookings/edits.
2. Open that River Oaks campaign and **Pause**, then Close. This frees its target scope; existing purchases retain their terms.
3. Choose **New campaign**, name it “Chapter offer”, search for plot **12** (or another Available unallocated plot), select it and enter **5%**. The inline preview is labelled Preview - not active. For unchanged plot 12 it shows INR 13,35,000, INR 50,000 booking and INR 12,85,000 balance. Click **Activate in demo**.
4. Close and **View customer site**. Plot 12 shows 5%; untargeted plot 11 has no campaign discount (INR 13,00,000 at its starting rate/premium). Layout, List and details agree.
5. Return to Marketing, Pause the new campaign, and verify the customer quote loses its discount. In its Paused editor change 5% to **7%**, then **Resume in demo**. Starting plot 12 becomes INR 13,09,000.
6. Create another draft targeting the same plot and try Activate in demo. The error identifies Chapter offer and plot 12. Save it as a draft or discard it; no partial activation occurs.
7. View customer site and complete a simulated booking. In Marketing, End the accepted campaign and confirm. My Account → My Purchase → View/Print Demo Receipt retains the accepted 7%, amount/balance and original references. Loan and registration stay separate. The booked plot is read-only in Inventory.
8. Open another editable draft. Make a valid title change, open **Demo Controls inside the drawer**, set **Next marketing action: Failure**, close controls and save. The failure retains your input. Retry; Recent changes contains exactly one successful entry for that title edit. Refresh to verify persistence.
9. Review ACCEPTANCE-D03.md and verification/d03-check.txt for controlled checks covering migration, stale quotes/editors, duplicate requests, allocation/roles, races and reset.

If a selected example is already allocated, use another Available plot. Do not Reset Demo just to follow this walkthrough unless you intend to clear all saved demo records. Reset has its own confirmation.

Designed & developed by Inoficia.
