# D10 review walkthrough

Use the existing local origin, prepared Aarav/Meera fictional profiles and ordinary services. The browser review used Aarav's existing RT-D01-0001, River Oaks Phase-II plot 12, already through D09 handover/acknowledgement. Fresh browser origins contain configuration only: make a normal booking first.

1. As the owner, open **My Account → My Purchase → Support & Updates → New request**. Purchase/customer/property prefill. Choose an Active category, enter a short fictional subject/description and submit. Note the DEMO-SUP reference.
2. In Demo Controls choose **Customer Support Team (Demo)**. Open the request. Inspect the narrow source summaries, save a separate private note, then use **Ask customer** with a public question. Question and Awaiting customer save together.
3. Return to the same customer. The question is visible; the private note is absent. Reply once and observe In progress.
4. As Support, choose **Resolve request** and enter a public explanation. As owner, explicitly Reopen with a reason. Resolve again as Support, then have the owner review/confirm Close against that second resolution. Ordinary replies are unavailable at Resolved; Closed is read-only.
5. Choose **Create follow-up request** from Closed. Select a current Active category and submit a distinct question. The new reference has its own history; the original Closed conversation remains intact.
6. In Support → Categories, rename/deactivate a category. Old requests keep their accepted labels and lifecycle actions. A new request offers only current Active choices. Try a stale selection or all-inactive catalogue using the controlled tests.
7. In Support → Project Updates, select a seeded venture and create a fictional Draft with a **Target date - Demo**. Review venture/audience, save and publish. The owner sees it in Venture updates. Prepare a correction, save a public correction reason and publish; Version history preserves the earlier content/date/time.
8. Set **Next support/update action: Failure** in Demo Controls. Attempt a valid save: input remains, business records do not change. Explicitly retry with current terms; one successful result is saved. Other scenarios remain unchanged. The test suites cover stale conversations, Close/Reopen races, changed categories, publication atomicity, direct IDs, reset/profile/view invalidation and original-ID recovery.
9. Reopen an owned request after handover/closure. Confirm the original payment/receipt/schedule, bank history, document evidence, registration/handover/acknowledgement and allocation remain unchanged. Resolving support or publishing information never completes a source-module milestone.

Verification: `npm run check`; focused D10 command: `node --test tests/support*.test.ts`. See [acceptance](ACCEPTANCE-D10.md), [browser evidence](verification/d10-browser.md) and [handoff](HANDOFF.md).

No live messages, payments, external services, legal registration or physical handover occur.
