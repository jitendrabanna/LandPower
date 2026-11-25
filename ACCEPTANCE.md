# Radiant Terra — D01 acceptance report

**Historical D01-R01 baseline.** The current checkpoint is **D01-R02**. Its 143-parcel River Oaks layout, updated inventory, 69-test run and current browser checks are recorded in [REVISION-D01-R02.md](REVISION-D01-R02.md). R02 supersedes the A-series/20-plot River Oaks descriptions below; these original observations are preserved as verification history.

Verified: 22 November 2026  
Client: Radiant  
Developer: Inoficia  
Internal project identifier: M_Inoficia_RL  
Project / npm package: radiant-terra-demo

## Result

The 13 requested acceptance areas passed the automated and browser checks described below. **Native printed/PDF output remains unverified:** the Print action was attempted, but the embedded browser timed out and did not expose a usable print preview. The on-screen receipt, its saved references, prices and branding were verified. No physical print job was submitted or claimed as verified.

No application changes were needed during this acceptance pass. This is a D01 browser-local demonstration, not production deployment or production-safe allocation.

## Commands actually run

`npm run check` completed with exit code 0:

| Check | Result |
| --- | --- |
| ESLint / React Hooks | Passed; zero warnings |
| Focused Node TypeScript tests | 64 passed; 0 failed, cancelled or skipped |
| Strict TypeScript | Passed |
| Vite production build | Passed; 48 modules |

`npm run preview` served that production build at `http://127.0.0.1:4183/`. Browser automation exercised the built files, not only the development server. The accepted assets were `index-DrUKIZ6j.css` and `index-aGsySvAP.js`. No package or lockfile changes were made.

## Acceptance matrix

| # | Requirement | Result and observed evidence |
| --- | --- | --- |
| 1 | Totals, layout, filters and details agree | **Pass.** Both ventures had 20 records. DOM comparisons matched every layout plot ID/status to its list record. River Oaks started with 12 Available / 3 Held / 2 Booked / 2 Sold / 1 Restricted; Meadows with 14 / 2 / 2 / 1 / 1. Combined Available + 200 sq yd + East + ₹35–45 lakh filters returned A-01, A-11 and A-12, with matching prices and details. |
| 2 | Plot and customer details load automatically | **Pass.** Switching to Meadows loaded B-12, its ₹16,500 rate and campaign context. Switching the booking selector to Meera loaded her prepared contact fields; returning to Aarav restored his details. Bank selection reused the displayed customer and plot. |
| 3 | Pricing and balance agree | **Pass.** A-12: ₹36,00,000 base + ₹1,00,000 premium − ₹72,000 base-only discount = ₹36,28,000 accepted; ₹50,000 booking; ₹35,78,000 balance. Detail, booking, saved account and receipt agreed. B-12: ₹33,34,000 accepted and ₹32,84,000 balance. Exact paise calculations, rounding and booking caps passed focused tests. |
| 4 | Success creates exactly one booking and receipt | **Pass.** A double-clicked successful retry created RT-D01-0001 with PAY-DEMO-0001 and RCT-DEMO-0001, one visible purchase and one receipt event. Automated tests verified a single coherent storage write and no writes on replay. |
| 5 | Failure creates no confirmed booking or successful receipt | **Pass.** Forced Failure retained the booking form and reported A-12 Available. A second tab showed Aarav's account empty before retry. Focused tests verified no purchase, payment, receipt, loan or success timeline was created. |
| 6 | Repeated confirmation creates no duplicates | **Pass.** Both the failed attempt and successful retry were double-clicked. Only the retry produced one transaction. Tests covered concurrent calls with the same request ID, replay after reopening, uncertain acknowledgements and rejecting an ID reused for different details. |
| 7 | Another profile cannot book a saved booked plot | **Pass.** Meera saw A-12 as Booked, an explanatory notice and disabled Book Plot. River Oaks showed 11 Available / 3 Booked after Aarav's booking. Tests also rejected Held, Sold and Restricted plots and reread changes made during the delay. |
| 8 | Each profile sees only its own purchases | **Pass.** Meera could not view Aarav's receipt URL and initially had an empty account. After her B-12 booking, Aarav's account showed only RT-D01-0001 and Meera's only RT-D01-0002. These prepared profiles are a demo ownership filter, not authentication. |
| 9 | Saves survive refresh and profile changes | **Pass.** Aarav's entire account content, including references, amounts and event times, was identical after reload. Meera's self-funded purchase survived reload; switching profiles restored each owner's purchase. Storage round-trip and snapshot tests also passed. |
| 10 | Reset restores initial data and cancels pending work | **Pass.** With two completed purchases present, Meera began B-11 confirmation. While its form displayed disabled Confirming controls, a second tab confirmed Reset Demo. The pending drawer disappeared; both accounts were empty, including after reload; both ventures regained their original totals. A-12, B-11 and B-12 were Available and the next payment result was Success. Tests cover reset before another tab's storage event as well. |
| 11 | Loan and registration remain separate and truthful | **Pass.** Aarav: Booking Confirmed, Payment Booking amount received — Demo, Loan Pending at fictional Demo Bank B, Registration Not started. Meera: Loan Not requested, Registration Not started. Remaining balances stayed explicit; neither view represented the full sale as paid or registered. |
| 12 | Desktop and mobile remain usable | **Pass for tested viewports.** Desktop layout, filters, booking, account and receipt were exercised at the normal approximately 1280 px viewport. At 390 × 844, plot selection, a complete self-funded booking, account, ownership switching and receipt remained usable. Mobile account and receipt had equal client/scroll widths of 375 px; the booking drawer also had no horizontal overflow. Section 8 additionally records 320 px and keyboard checks. |
| 13 | Branding and labels follow the specification | **Pass.** Default title was Radiant Terra \| Real Estate & Communities; account, Explore and receipt titles used their respective Radiant Terra view titles. Brand, descriptor, tagline, My Account, separate Demo / Simulated badge and the exact Designed & developed by Inoficia. credit were checked. The credit appeared in the introduction, app footer and receipt footer. M_Inoficia_RL did not appear in customer-visible page text; internal metadata and the radiant-terra-demo:v1 namespace remain in configuration/documentation. River Oaks was clearly a real venture with simulated inventory and transactions; Meadows remained fictional. |

## Test coverage

- `tests/pricing.test.ts`: exact paise arithmetic, rounding, capped booking amounts, INR formatting and invalid inputs.
- `tests/booking-consistency.test.ts`: single-write commits, request-ID replay/concurrency, changing availability, other-profile exclusion and immutable accepted snapshots.
- `tests/model.test.ts`: inventory, dimensions, failure/success, ownership, truthful milestones, saved events, validation and brand/documentation consistency.
- `tests/persistence-service.test.ts`: storage round trips and failures, async capture/cancellation, profile changes, one-use payment scenarios, reset and legacy compatibility.

Browser console inspection on the completed acceptance tabs found no warnings or errors. The Print timeout was a browser-control failure and is recorded separately, not treated as a successful print test.

## Evidence and limits

- Desktop successful purchase: [acceptance-success.jpg](verification/acceptance-success.jpg).
- Failed simulation: [acceptance-failure.jpg](verification/acceptance-failure.jpg).
- Print was clicked, but the embedded browser's mouse dispatch timed out; subsequent page evaluation also timed out. The affected disposable tab was closed, and testing continued from the saved account in another tab. Printed/PDF pagination and physical printing were **not verified**. The standard `window.print()` action and existing A4 CSS remain in the application.
- Mobile checks used viewport emulation, not a physical phone. This was not an exhaustive cross-browser, screen-reader, accessibility, load or security audit.
- No live payment, bank, identity, government, messaging or deployment verification applies to D01; these integrations are intentionally absent.
- Browser-only persistence is shared by the prepared profiles at one origin. The checks do not establish cross-device locking or production-safe concurrency.

## Handoff

Acceptance-created purchases and pending work were cleared through the verified reset. Aarav is selected and the initial River Oaks Explore view is restored. Temporary viewport overrides were removed and the extra test tab closed. The owned preview server was stopped after testing. Msol's port 5173, configuration and data were not changed.

To review again:

```powershell
cd "D:\Radiant Terra\radiant-terra-demo"
npm run dev
```

Open `http://localhost:5183/`. Alternatively, `npm run preview` serves the completed production build on 4183. Different hostnames/ports have separate browser storage origins.

Designed & developed by Inoficia.
