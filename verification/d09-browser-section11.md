# D09-P11 browser evidence

24 November 2026 IST; existing in-app browser tab at http://127.0.0.1:5183/. Approved Land Power branding. No dataset reset, storage injection or test-fixture seeding.

1. Opened Demo Controls from Meera's empty My Purchase and selected Failure only for Next registration & handover action. Entered Documentation and opened Registration & Handover, then existing Aarav purchase RT-D01-0001.
2. Opened Add private note, entered a clearly labelled section-11 QA note and saved. During processing, input/save were disabled. The simulated failure retained the exact text and showed the failure explanation, Reload latest and Try again · confirm current details. No optimistic saved result appeared.
3. Explicitly chose Try again. Success appeared only after the save; reopening the detail showed one copy of that note with its actual IST timestamp. Registration remained Preparing, Required samples 0/2, readiness Pending items, and Record demo registration remained disabled. Existing verified settled financial values were unchanged in the display.
4. Attempted to interrupt another short note save using reload. The note actually committed and its completion was visible. Its test text describes the intended interruption scenario, not proof that recovery occurred. This attempt is not counted as refresh-recovery verification. Durable handle/outcome recovery is verified by the controlled service tests; browser recovery controls remain unrun.
5. Final screenshot: `d09-section11-save.jpg`. Browser left on the existing Documentation case, with private notes expanded. Two additional QA notes and one terminal failed-action outcome are retained; no original records were removed and no completion/payment/appointment was created. The consumed D09 scenario returned to Success.

No actual printer output or mobile-width layout was tested here. Earlier section-10 browser limitations remain documented in D09-PROGRESS.md. This is a section checkpoint, not final D09 acceptance.
