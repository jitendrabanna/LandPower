# Radiant Terra — D01-R02 review

**D01 - Ready for review** · 22 November 2026  
Real Estate & Communities · Your next chapter starts here.  
Client: Radiant · Developer: Inoficia · Internal project identifier: M_Inoficia_RL

## What changed

The local development server had been stopped after R01 verification. It was restarted on **http://localhost:5183/** and is left running for review. Msol/MsolRAG on 5173 was not stopped or reconfigured. A `Start-Radiant-Terra.cmd` launcher and README instructions explain how to restart the app and keep it running. This remains local-only access, not UAT hosting.

River Oaks now opens a selectable plan based on the supplied photograph rather than the earlier generic 20-plot grid. The photograph contains the client's real venture; prices, contacts, bookings and banking remain simulated. The [BBG project example](https://www.bbgindia.com/project?id=81621204-dc9e-4480-8625-735e74c12bed) was inspected as an interaction reference for numbered parcel selection and zoom controls. No BBG code, inventory or map data was imported.

- **143 numbered parcel traces**, with original relative arrangement, irregular boundaries, 40 ft roads, parks, utility area and north compass.
- Click a parcel, find a plot number, zoom, drag to pan, fit the plan, locate the selected parcel, expand the map, or switch to the original photograph with selectable overlays.
- The List, filters, details, booking, account and receipt use the same saved plot records and human-readable plan numbers. White is Available; yellow is Sold; crossed is Mortgage / Restricted. Booked parcels change colour and cannot be booked again.
- Initial photo-based counts are **83 Available / 0 Held / 0 Booked / 41 Sold / 19 Restricted**. The fictional Meadows venture retains 20 plots and Held/Booked examples.
- Keyboard arrow keys traverse matching parcel numbers. Enter/Space selects a parcel; controls have labels and visible focus. Returning from the expanded map to details focuses the selected plot heading.
- Existing A-series accepted purchases remain unchanged and visibly labelled as earlier illustrative plots. They do not reserve numbered River Oaks parcels. New RO-001…RO-143 purchases capture accepted parcel geometry alongside existing snapshots.

## Accuracy and delivery limits

This is a trace of a perspective photograph, **not a georeferenced survey or an authoritative location/availability service**. It shows relative positions on the supplied plan. Road-facing directions are indicative. Plot 142's small edge number and boundary need confirmation from the original plan; this note is also shown in its details.

The photo does not support reliable extraction of each legal area or dimension. **200 sq yd, 40 × 45 ft, premiums and prices are demo inputs**, clearly labelled in the details, booking, account and receipt. The drawn shapes are not scaled to those commercial measurements. Original plan/CAD or a legible plan and plot register would be needed to replace them with verified geometry, dimensions and current inventory. No approval or investment-return claim is added.

Native Print/PDF output remains unverified after the embedded-browser limitation recorded in R01. The receipt page and references were checked again; no physical printing or new native print attempt occurred. The app retains its standard print action and A4 print stylesheet.

## Checks actually completed

| Check | Result |
| --- | --- |
| `npm run check` | **Pass:** 69 tests, zero lint warnings, strict TypeScript and Vite production build |
| Geometry and saved schema | **Pass:** 143 distinct IDs/numbers, valid nondegenerate coordinate sets; malformed geometry and mismatched plot identity rejected |
| Existing saves | **Pass:** R01 fixture upgraded once; earlier A-series purchases and accepted amounts remain intact; no accidental allocation to real plan numbers |
| Map selection | **Pass:** clicked Plot 20; details showed its section and East-facing indication; selected Plot 41 while zoomed |
| Pan/zoom/photo | **Pass:** Locate selected showed 300%; dragging changed the SVG viewport; Fit returned to 100%; original photo aligned with selectable parcel overlays |
| List and filters | **Pass:** Sold list showed 41 of 143 plots; Held produced a useful empty state; invalid plot 999 showed guidance; Find plot 12 cleared filters |
| Unavailable inventory | **Pass:** Sold Plot 1 and mortgaged Plot 125 showed appropriate explanations and disabled booking |
| Failure and retry | **Pass:** forced failure for Plot 12 created no confirmed purchase/receipt; retained form retried successfully as RT-D01-0001 with one payment and receipt |
| Price and milestones | **Pass:** Plot 12 accepted ₹36,28,000; booking ₹50,000; balance ₹35,78,000. Demo Bank B remained Pending; Registration Not started |
| Ownership and persistence | **Pass:** Meera's account stayed empty, could not book Aarav's Plot 12, and Aarav's saved account survived reload/profile switching |
| Reset | **Pass:** isolated browser QA transactions cleared and Plot 12 returned to Available. Reset-during-pending and duplicate-request invariants passed the focused tests again |
| Responsive and keyboard | **Pass:** 390 px expanded map/search/zoom, arrow-key selection from Plot 11 to 10, detail focus, and 320 px booking drawer. No horizontal page overflow observed |
| Console | **Pass:** no browser console warnings/errors observed on tested local tabs |

Browser checks used the development build on 5183. The production bundle was built successfully; this revision did not repeat the full browser journey against the preview server. Earlier full D01 acceptance remains recorded in [ACCEPTANCE.md](ACCEPTANCE.md), with its old A-series inventory descriptions superseded here. The 69-test run includes pricing, duplicate attempts, atomic commits, customer ownership, failed payment, reset during pending work and persistence.

QA transactions were created at the separate `127.0.0.1:5183` origin and reset. Existing `localhost:5183` purchases were preserved. Temporary viewport overrides were reset, temporary reference/QA tabs closed, and the localhost review tab and development server left available.

## Review evidence

- [Desktop layout](verification/river-oaks-layout-r02.jpg)
- [Expanded plan](verification/river-oaks-expanded-r02.jpg)
- [Mobile zoomed plot](verification/river-oaks-mobile-r02.jpg)
- [Saved purchase](verification/river-oaks-purchase-r02.jpg)
- [Failed payment](verification/river-oaks-failure-r02.jpg)

Use the [README walkthrough](README.md) to review D01-R02. Browser-only storage limits remain unchanged: prepared profiles are not authenticated accounts, and localStorage does not provide cross-device sharing or production-safe allocation. No external payment, banking or messaging service is connected. D02 awaits explicit client approval.

Designed & developed by Inoficia.
