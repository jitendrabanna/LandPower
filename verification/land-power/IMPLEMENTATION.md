# Land Power homepage implementation

Completed locally on 2 December 2026. No deployment, DNS changes, production writes, commit or push.

## Result

The public root page follows the approved ivory-and-gold composition: slim utility bar, separate customer and employee login links, the supplied original logo, plot-focused hero, overlapping property finder, four categories, development overview cards, company-story and site-visit panels, company and leadership content, customer feedback, gallery, CSR, contacts and legal links. Desktop, tablet and mobile layouts use live HTML and responsive CSS.

The supplied logo is unchanged, including its English subtitle and transparency. SHA-256: `ffaa9facf5c7aec4ca3311f026df769aea527fa37d2e7cdf0cee2b3881a53dae`. CSS accommodates only transparent margins; measured visible alpha bounds are `(414, 447, 1634, 1552)` on the original 2048-square canvas. No separate Telugu tagline or dark logo panel is used. The gateway reference was inspected and omitted because its alternate signage competes with the approved identity.

## Architecture and preserved workflows

- The existing React/TypeScript/Vite app and hash navigation remain. `Website` selects public content or the existing simulation by its existing deep links. `DemoExperience` loads the original `App` and `DemoStore` only when needed. Public browsing does not initialize the simulation store.
- Existing demo destinations such as `/#explore`, `/#account`, staff workspaces and document/receipt deep links remain supported. A Public website link returns to the homepage.
- `/portal?entry=customer` and `/portal?entry=employee` use the same existing authenticated server portal. The query chooses presentation only; server sessions still determine permissions and destinations. Customer registration and activation remain available through Customer Login. No new credential store or role assignment is introduced.
- Internal project/package names, storage keys, session cookies, server endpoints, business schemas, accepted records, simulation settings and production configuration are preserved. Historical saved document branding remains stored with its original snapshots; new documents use the current shared brand.
- Existing uncommitted startup repair work was retained. The only change to the existing untracked `scripts/start-local.ps1` is accepting the new Land Power page title in its website readiness check. `Start-Radiant-Terra.cmd`, `vite.config.ts`, `scripts/local-login-origin.ts`, `tests/local-login-origin.test.ts` and earlier startup verification files were already changed/untracked before this task and were not otherwise edited.

## Connected content and remaining data/services

Public browsing uses the current website’s Ongoing, Upcoming and Completed **development overviews**, with local detail pages and separate category descriptions. These are not named ventures or inventory. URL-based filters retain selections through details/back navigation and provide reset and empty states. Only the ongoing overview explicitly identifies residential plots, so property-type filtering does not invent classifications for the other overviews.

A read-only query of the local server project catalogue returned **zero projects**. The legacy simulation includes a client-supplied River Oaks snapshot and fictional records, with simulated pricing/bookings; those were not republished as current Land Power inventory. A future genuine catalogue requires approved named-project records and public marketing fields (type, status, images, locations, resources and publication authority).

No anonymous enquiry submission endpoint exists in the local API. Its existing enquiry flow is a profile-bound local simulation. All site-visit buttons therefore open one accessible contact dialog using the verified call, email and WhatsApp destinations. WhatsApp prepares a draft; email opens the mail client. Nothing is automatically sent, no enquiry is silently stored in the demo, and no appointment or submission success is claimed. A public intake service with validation, consent, rate limiting and real response contracts is the specific remaining integration. Submission/loading/success/server-error states are not fabricated in the contact fallback.

## Changed and added source files

| File | Change |
| --- | --- |
| `src/main.tsx` | Public entry point and scoped stylesheet; existing portal routing retained |
| `src/Website.tsx` | Public/demo route boundary |
| `src/DemoExperience.tsx` | Lazy wrapper around the unchanged existing application/store |
| `src/components/PublicHomepage.tsx` | Public navigation, hero, finder, filters, details and visit dialog |
| `src/components/PublicSections.tsx` | Company, leadership, feedback, gallery, CSR, contact and footer |
| `src/components/MarketingPhoto.tsx` | Responsive local photography |
| `src/domain/publicMarketing.ts` | Reviewed public content, contact destinations, filters and route classification |
| `src/public-homepage.css` | Responsive ivory/gold styling and original-logo display |
| `src/components/BrandLockup.tsx` | Direct original-logo use |
| `src/components/Header.tsx` | Return link from the simulation |
| `src/config/brand.ts` | Shared visible Land Power identity and provider credit |
| `src/portal/Portal.tsx` | Login branding and customer/employee presentation; authentication logic retained |
| `index.html` | Page title, description, social preview, favicon and no-JavaScript contact fallback |
| `public/assets/land-power/` | Unchanged logo and 14 optimized photo variants/portraits |
| `tests/public-marketing.test.ts` | Four focused filtering, route preservation and contact-link tests |
| `tests/handover-summaries.test.ts` | Newly generated branding assertion uses shared current brand |
| `scripts/start-local.ps1` | Minimal title-match adjustment within pre-existing startup work |
| `README.md` | New homepage section and local run guidance; historical documentation retained |
| `verification/land-power/` | Check logs, screenshots, image provenance/checks and this report |

## Public sources and assets

The complete supplied prompt, source notes, manifest and original images were read/inspected at `D:/Radiant Terra/Land_Power_Homepage_reference/land-power-homepage-reference/`.

- [Land Power homepage](https://www.landpower.in/): published development categories, contact details, customer feedback, gallery and CSR.
- [About Land Power](https://www.landpower.in/about): company story, managing director name, role and narrative.
- [Open plots service](https://www.landpower.in/services/open-plots): category information. Service-level approval claims were not converted into project-level assertions.
- Other category destinations use the public site’s existing links: [Luxury Villas](https://www.landpower.in/services/luxury-villas), [Residential Spaces](https://www.landpower.in/services/residential-spaces), [Commercial Spaces](https://www.landpower.in/services/commercial-spaces). Full content extraction of those pages was unavailable; local copy stays at the verified category level.
- Existing legal destinations are [Privacy Policy](https://www.landpower.in/privacy-policy) and [Terms & Conditions](https://www.landpower.in/terms-and-conditions). The latter was linked by the public site but its page content could not be fetched by the web reader.
- Hero: supplied `land-power-open-plots-hero.png`, originally [ongoing.png](https://www.landpower.in/assets/projects/ongoing.png).
- Supporting villa imagery: supplied `land-power-villa-reference.png`, originally [hero.png](https://www.landpower.in/assets/hero/hero.png).
- Published overview imagery: [upcoming.png](https://www.landpower.in/assets/projects/upcoming.png) and [completed.png](https://www.landpower.in/assets/projects/completed.png), downloaded locally.
- Real published portraits: [Ramakrishna Rompivalasa](https://www.landpower.in/assets/founder/79116.png) and [Sri Mantri Rajasekhar Garu](https://www.landpower.in/assets/CUSTOMERS/Rajasekhar.jpg).

Runtime images are local, with no old-site image hotlinks. Photo widths are 480/800/1400 pixels; portraits are smaller derivatives. `prepare-images.py` records the process, and `image-check.json` records dimensions, sizes and the unchanged logo checksum. The unused gateway and reference preview were not shipped as UI.

## Frontend checks

- `npm run typecheck`: passed.
- `npm run check`: passed on the final functional source; runs `npm run lint`, `npm test`, and `npm run build` (TypeScript plus Vite).
- **621 tests passed, 0 failed**. Four new public-marketing tests cover valid/invalid filters, unknown type/status combinations, reset, all existing demo deep-link families and safely encoded contact drafts.
- A pre-existing test hard-coded the previous brand for newly generated handover summaries. It was updated to the shared current brand; no business behavior was changed to satisfy it.
- `git diff --check`: passed; Git prints normal CRLF normalization notices for existing Windows files.
- The existing large simulation chunk warning remains: approximately 801 kB minified. It is now loaded on demand; the public entry bundle is approximately 256 kB (79 kB gzip). No performance score is claimed.

Full output: [check.txt](check.txt).

After the final footer typography, contact-heading spacing and Home-anchor refinements, `npm run build` (including TypeScript) passed again. Output: [final-build.txt](final-build.txt).

## Backend checks

`npm run test:server`: **17 passed, 0 failed**, using the suite’s isolated temporary database. This covers signup/sign-in/session ownership, staff/customer restrictions, reservations, replay/recovery, CSRF, origins, rate limiting, role revocation and database permissions. No live bookings, payments, enquiries, emails or WhatsApp messages were sent. No production data was used or changed.

Full output: [server-check.txt](server-check.txt).

## Browser checks

Tested locally with the existing Vite/API scripts:

- Logged-out homepage, category pages and overview details render with one H1 and working section navigation.
- Open Plots + Ongoing returns the published ongoing overview. Open Plots + Completed shows the empty state. Reset restores three overviews. Status selection survives opening details and returning.
- Header/hero/detail/contact visit actions share the contact dialog. Context appears in the draft destination. Escape closes it and restores focus; Tab and Shift+Tab wrap between its controls. Contact links were inspected, not sent.
- Mobile menu opens, closes with Escape, and navigates to sections. Section navigation moves keyboard focus to the content. Both login links remain visible on mobile.
- Customer Login retains registration/activation controls and required-field validation. Employee Login opens its sign-in presentation. Both still use the existing server session mechanism; no real account credentials were entered.
- The existing simulation opens with its saved selection and purchase count intact. Its customer account route opens normally. Backend role behavior is additionally covered by the isolated test suite; a real staff/customer authenticated browser session was not created.
- Responsive layouts inspected at 1440, 768, 390 and 320 pixels. No document horizontal overflow was observed (content widths 1425, 753, 375 and 305 pixels, allowing for the browser scrollbar). Logo artwork stays inside its display viewport.
- Final full-page screenshots include all loaded photographs and real portraits. The clean reload rendered without an application error overlay. During an intermediate file extraction, Vite emitted a transient hot-reload import warning; the final build/reload and browser checks pass.
- Gold button labels were darkened after review. No formal accessibility certification, automated accessibility audit, physical-device test or performance benchmark was run. Browser zoom shortcuts did not change the emulated viewport, so a true 200% zoom check remains unverified.

Screenshots: [desktop](desktop.jpg), [full desktop](desktop-full.jpg), [mobile](mobile.jpg), [full mobile](mobile-full.jpg), [tablet](tablet.jpg), [visit dialog](site-visit.jpg).

## Run locally

Frontend only:

```powershell
cd 'D:\Radiant Terra\radiant-terra-demo'
npm run dev
```

Open `http://127.0.0.1:5183/`. For working database login, start Docker Desktop and use the existing `Start-Radiant-Terra.cmd`, or run `npm run server:start` alongside the frontend with the existing local database configuration. No install, migration or seed is needed for this update. Deployment remains a separate step.
