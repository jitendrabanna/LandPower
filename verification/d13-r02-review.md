# D13-R02 — vivid vector layout and section-10 follow-through

25 November 2026 IST. Existing application and storage namespace retained; no next module.

## Requested visual change

- Saturated Available green (#4ade80), Registered coral (#fb625d), Booked amber (#ffcd26), Sold orange (#ff964f), Held violet (#b18aff), Restricted golden hatching, and Selected blue (#0866db).
- Lime parks, cyan utility, dark slate roads, stronger parcel boundaries and heavier plot/road text.
- One status-derived key inside both normal and expanded map views; removed the contradictory White/Available legend for River Oaks.
- Existing SVG geometry remains resolution-independent; original photo is unchanged. No additional media, dependencies, commercial values or runtime data were introduced.
- Calculated label contrast for solid plot fills: Available 8.55:1, Registered 4.97:1, Booked 9.94:1, Held 5.64:1, Sold 6.90:1, Selected white label 5.34:1. These measurements do not claim a complete accessibility audit; fit-to-screen labels still benefit from zoom.

## Browser checks — passed

Existing local tab http://127.0.0.1:5183/#explore, 1280×720 desktop and 390×844 mobile. Temporary viewport override reset afterward.

- All 143 numbered parcel elements retained; status and geometry relationships unchanged.
- Actual computed SVG fills match the new palette.
- Expanded plan, fit-to-plan and 500% zoom inspected visually; SVG text and edges remain sharp.
- Original-photo switch retains all 143 selectable overlays; Plan switch restores vector view.
- Mobile key wraps, controls remain usable, page content width 375px within 390px viewport; no horizontal page overflow.
- Locate selected reaches 300%; ArrowRight moves keyboard focus/selection from Plot 12 to Plot 13. Find plot restores Plot 12; Fit plan restores 100%.
- Browser console errors: none observed.
- No booking/payment/administrative action was submitted during visual checks. Existing review data retained; no Demo reset.

Screenshots: [desktop](layout-vivid-desktop.jpg), [500% detail](layout-vivid-500.jpg), [mobile](layout-vivid-mobile.jpg).

## Pending Administration section-10 check

Found and repaired a boundary defect: safe revision increments were checked only inside the successful branch. A structurally exhausted staff/settings/access revision could consume a simulated Failure despite being ineligible for a valid save. Capacity validation now precedes either scenario, and checks access increment only for an actual role/status change. Dataset revision overflow also rejects. No-op and exact historical replay keep their established ordering.

Two isolated tests cover both Success/Failure with exhausted staff, settings, access or dataset counters; they require the entire state/outcome set to remain unchanged. Name-only saves at the last safe access revision remain valid and do not increment that counter. These fixtures do not alter runtime data.

## Actual checks

`npm run check`: **PASS** — lint, **608/608 tests**, TypeScript and Vite build. Includes 36 D13 tests and the existing parcel/booking/preservation tests. See [command output](d13-r02-check.txt). Production main JS 1,017.75 kB, gzip 275.59 kB; the existing Vite 500 kB chunk advisory remains nonblocking.

Unrun for this follow-up: physical-device testing, exhaustive screen-reader/colour-vision audit, and another full manual Administration walkthrough. The original R01 acceptance evidence is retained. No production security/integration claims.

## Review

Open Explore Plots → River Oaks → Expand layout. Inspect the colour key, zoom to 500%, then Fit plan. Toggle Original photo and Plan. On narrow screens the key wraps and zoom/search remain available. The app remains at D13 for review.
