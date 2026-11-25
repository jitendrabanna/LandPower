# D09-P12 browser verification

24 November 2026 IST; existing in-app tab at http://127.0.0.1:5183/, approved Land Power branding. No storage injection, seed replacement or Reset Demo.

Passed:

- Opened Aarav's existing RT-D01-0001 coordination detail, closed it during loading, then reopened it. The new panel showed Loading followed by the correct current detail. The old panel's result did not appear immediately on reopen.
- Demo Controls has one Next registration/handover action setting. Selected Failure while the other controls remained at their existing values.
- Submitted a private test note labelled as failure-only. Processing disabled confirmation; the definitive simulated failure showed its explanation and preserved the exact text. After current information reloaded, the text and explicit retry were enabled. No success or completion label appeared.
- Captured `d09-section12-failure.jpg`. Chose Cancel / close and explicitly discarded only the unsaved text. The saved notes did not contain the section-12 text. Existing Preparing, Pending items, no appointment, and no handover states remained.
- Reopened Demo Controls: D09 was back to Success, and the displayed other scenario settings were unchanged. The automated matrix additionally verifies independence with those other controls deliberately set to Failure/Unavailable, which is stronger evidence than their default Success display.
- Returned to customer mode, then My Account. The staff view cleared; Meera's No purchases yet state contained no former case, private note or recovery display. Browser left there for the next review.

The failed attempt's technical metadata is intentionally retained. No business note, appointment, registration, handover, payment or customer record was added. The saved dataset was not reset.

Controlled tests, rather than this browser sequence, establish cancellation before a mutation commit during A → B → A, reset and away-and-back profile changes. They also establish historical recovery after a completed commit. Full interrupted-request recovery UI, mobile viewport, actual printing and the complete milestone workflow remain outside this checkpoint's browser coverage.
