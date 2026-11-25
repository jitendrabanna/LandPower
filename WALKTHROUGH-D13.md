# D13 review walkthrough

Open `http://127.0.0.1:5183/`. Existing browser data is retained; the review browser has seven D13 successful changes, restored original staff assignments and fictional email/hours with phone cleared. A clean installation begins with empty contacts. Do not reset the review browser merely to reproduce that initial state; reset evidence uses isolated fixtures.

1. Browse the public homepage/ventures. Fixed Radiant Terra branding, D12 copy/FAQs and live commercial controls remain. Contact information appears once after FAQs; a clean dataset truthfully says not configured.
2. Demo Controls → **Administration Team (Demo)**. Inspect **Team Access**, expand the read-only role/ownership matrix, then note **Shared Settings** and **Administration History**. Administration has no inherited department access.
3. Edit a non-administrator such as **Finance Team (Demo)**. Rename it and Apply changes; the stable `finance-team` ID remains. Earlier actor evidence and owners stay unchanged (controlled P fixture).
4. Assign Sales and save. Choose that profile freshly from Demo Controls: Enquiries opens and old Finance routes/actions are denied. Return to Administration and restore Finance.
5. Deactivate the same profile, verify it disappears from active choices, then reactivate through its directory record. The S tests show that old pending work stays invalid after restoration; access revision advances on both changes.
6. Shared Settings: enter the fictional email/phone/hours examples and Save settings. View customer site to inspect coherent current values without publishing D12. Clear a field explicitly and verify after reopening/reload.
7. Change hours, set **Next administration action → Failure** and save. The entered text remains; the durable public panel still has previous values. Click Save settings again deliberately for a new confirmed operation. It succeeds once.
8. Repeat Failure for an access edit, inspect retained input and unchanged permissions, then retry/restore the original profile. Self-deactivation/demotion reject. Latest-roster competing-admin and last-admin safeguards are covered by D/S fixtures.
9. Administration History lists only successful compound changes, with before/after values and truthful pre-change actor/time. Controlled tests demonstrate private-history denial, public DTO allowlisting, lost-response recovery and old-result replay that never restores old values.
10. Run `node --test tests/administration*.test.ts` for migration, populated preservation, atomicity, access ABA, profile/editor/reset and recovery. Reset fixtures restore original seeds/null contacts without touching browser review data. Do not proceed to another module.

Startup/build/check commands and limitations are in [README.md](README.md); [46-check evidence](ACCEPTANCE-D13.md) and [screenshots/observations](verification/d13-browser.md) accompany the handoff.

Designed & developed by Inoficia.
