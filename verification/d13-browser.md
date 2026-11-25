# D13 browser verification — 25 November 2026 IST

Tested the existing in-app browser tab at `http://127.0.0.1:5183/`; the unrelated port 5173 application was untouched. All changes used visible normal forms/services. No browser-store editing, injected runtime helpers, fabricated history or destructive reset was used.

1. Before D13 changes, existing CMS heading/three FAQs, current offer, River Oaks browsing and accepted allocated plot state remained visible. New Contact information showed **Contact information has not been configured for this demo.**
2. Administration selection opened Team Access and its three tabs. Role matrix listed all eight teams, capabilities/ownership and current active counts.
3. Renamed `finance-team` to **Finance Review Team (Demo)**, then assigned Sales. Fresh selection opened **Enquiries**, showed the new current identity and offered Sales actions. Direct former `#finance` navigation displayed **This workspace is unavailable to your current role.**
4. Administration restored Finance role and deactivated the profile. The active selector omitted it. Set D13 Failure and attempted name restoration/reactivation: clear failure, retained input and unchanged inactive baseline. Deliberate Apply changes succeeded, restoring **Finance Team (Demo)** / Finance / Active. No replacement identity appeared.
5. Saved `support@radiant-terra.example`, fictional `+91 00000 00000`, and **Demo hours: Monday-Saturday, 9:00 AM-6:00 PM IST**. Explicit customer transition showed all three values in one panel without any CMS publication.
6. DOM placement order was FAQ → Contact information → footer; panel count one, contact links zero. Cleared phone and saved. Changed hours to **Demo hours: Monday-Friday, 10:00 AM-5:00 PM IST**, selected D13 Failure and saved: input retained, failure displayed. A separate temporary public tab showed old Saturday hours, new email and no phone. Closed the temporary tab. Explicit fresh Save settings succeeded.
7. Administration History showed exactly **seven successful D13 events** (four staff and three settings) with actual IST times. Neither simulated failure appeared as a success. Earlier data preservation/replay is additionally proven by controlled populated fixtures.
8. Attempted self-deactivation through the normal form: **You cannot deactivate yourself or remove your own Administration role.** Returned the local selection to Active without changing the saved administrator.
9. At **390×844**, settings fields/actions were readable without horizontal page overflow. Keyboard Tab from email reached phone; Enter activated Keep editing; unsaved hours remained after cancelling navigation. Explicit discard left the editor without saving. The shared native dialog component provides focus containment/Escape and focus return.
10. Restored normal viewport. Retained the working preview and screenshots. Public contacts are fictional review input; no messages, payments, business milestones or new publications were created. Destructive reset and corrupt-data tests are isolated automated fixtures.

## Evidence

- [Team Access / ownership matrix](d13-team-access.jpg)
- [Narrow settings form](d13-settings-mobile.jpg)
- [Current public contact panel](d13-public-contact.jpg)

Final reload retained the cleared phone/current hours; Escape retained dirty text and explicit discard left it unsaved. The final browser console query returned no error entries. Physical devices, OS print output and exhaustive assistive technology were not tested.
