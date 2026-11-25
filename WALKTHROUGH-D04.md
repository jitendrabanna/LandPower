# D04 review walkthrough — Land Power

Checkpoint D04-R01 · 23 November 2026 · Designed & developed by Inoficia.

1. Open http://localhost:5183/. Keep **Aarav Demo**, choose an Available plot (e.g. River Oaks 12 in a fresh demo), and **Enquire about this plot**. Enter a short request and submit. Note ENQ-0001 in My Account → My Enquiries. Book Plot remains independently available.
2. Demo Controls → **Enter Sales Team (Demo)**. Open the enquiry. Add an internal note, next action and a follow-up date. **Save follow-up**. Enter a future date/time labelled IST and a meeting instruction labelled visible to customer. **Plan demo visit**.
3. Close the panel, **View customer site**, then My Account → My Enquiries. Confirm progress and the visit are visible, while the internal note/task are absent. Switching to Meera shows only Meera's enquiries.
4. Return to Sales and the enquiry. **Generate indicative quotation**, review the base-only discount and deposit, then **Share in My Account**. As the owner, View/Print Demo Quotation. It says Demo Indicative Quotation and does not reserve or lock a price. For physical printing use a normal browser's print preview.
5. Through Inventory change this available plot's premium/rate, or through Marketing pause its applicable offer. Return to the customer quotation: its saved amount stays unchanged, with a separate current-terms notice.
6. **Continue to booking**. Review the old/current terms and explicit changes. Confirm the simulated ₹50,000 payment (or capped deposit). My Purchase and the receipt show the current accepted amount; My Enquiries shows **Booking confirmed** and one linked purchase.
7. Return to Sales: the enquiry is Converted, follow-up is cleared, quotation generation/Close/Reopen are absent. Its existing Planned visit is still Planned and can be rescheduled/cancelled (completed only once its time arrives).
8. Create a second enquiry for another available plot/customer. Inside its panel, Demo Controls → **Next sales action: Failure**. Enter an internal note and save: error, text retained, no note/history committed. Retry: one saved note and one successful action entry. Refresh and reopen to verify persistence.
9. Try submitting the same open interest again with new text. **Open existing enquiry** retains that text; it is appended only through **Add message**. Inspect automated evidence in ACCEPTANCE-D04.md for stale quotes/revisions, publication limits, cross-enquiry/owner lookups, partial mutations, race handling and reset.

Optional: a previously completed direct booking can be explicitly selected in **Link confirmed booking** for a matching open enquiry. It does not charge again. Closing an enquiry with a Planned visit asks to cancel that visit too; reopening restores neither the visit nor old follow-up.

Reset only when you intend to discard this browser's saved demo work. No steps send external messages. Stop at D04 for review; D05 is not implemented.
