# Land Power Phase 2 — local implementation and validation

Reviewed 2 December 2026. No commit, push, deployment, DNS change, live payment, external message or bank referral was performed.

The River Oaks venture page, authenticated simulated booking/customer journey, persistent marketing gallery and ten-photo seed are implemented locally. The existing department simulation remains a separate browser-local dataset. This is an important incomplete service connection, described below; this delivery does not claim that every operational department now shares the new server customer records.

## Open and run

- Website: http://localhost:5183/
- River Oaks: http://localhost:5183/#projects/river-oaks-phase-ii
- Selected plot: /#projects/river-oaks-phase-ii?plot=RO-012
- Gallery: /#projects/river-oaks-phase-ii?section=gallery
- Customer: /portal?entry=customer; booking return: /portal?entry=customer&book=RO-012
- Employee: /portal?entry=employee
- Customer destinations: #overview, #payments, #documents, #support, #registration, #assistance and #activity, retaining ?purchase=<owned-reference>.
- Existing browser simulation: /#explore and /#account. Existing UUID server reservations: /portal?entry=customer&records=server. These remain available and are not silently imported.

The existing development-origin middleware redirects localhost portal entry to 127.0.0.1 so authentication uses its configured origin. This is intentional.

From `D:\Radiant Terra\radiant-terra-demo`, the normal launcher is `Start-Radiant-Terra.cmd`. It starts Vite on 5183, Docker/PostgreSQL when necessary, and the API on 5283. The current-user Windows Startup shortcut remains installed. The launcher was run successfully after the final changes; both website and image requests returned HTTP 200. A full Windows reboot was not performed in this validation. Automatic start occurs after Windows sign-in, not before sign-in.

Existing package commands remain `npm run dev`, `npm run db:start`, `npm run db:migrate` and `npm run server:start`. The additive Phase 2 migration has already been applied locally. Do not regenerate existing environment files.

## Seed and sign-in

Exact command, run from the repository:

```powershell
npm run gallery:seed -- "D:\Radiant Terra\Land_Power_Phase2_reference\land-power-phase2-reference"
```

Employee login is `marketing.demo@example.test`. Its generated local password and URL are in `server-data/local-marketing-login.txt`. The file is ignored, outside public assets, and denied by the development server; credentials are not in client code or this report. Routine reruns retain the password and do not reinstate revoked venture assignments.

First execution created the intended marketing employee, imported 10 published records, and selected exactly one cover and one hero (photo 07). A second execution imported 0, retained all 10 IDs, and retained 10 published / 1 cover / 1 hero. Final database inspection again found 10 records, 538,346 original bytes, 10 published, one cover and one hero. See `seed-rerun.txt` and `local-final.json`.

Customer sign-in uses the existing server account/activation mechanisms. Browser QA used a generated fictional customer in a disposable isolated database; that account and its booking have been removed with the review database. No reusable customer password was added to the actual application database. For repeat isolated review, build first, then run `node --env-file=.env.server server/review-phase2.ts`; it serves port 5284 and writes ignored review credentials to `server-data/phase2-browser-check.json`. Stop it with Ctrl+C to remove its uniquely named review database. Never use real identity documents in these simulations.

## Design and preserved records

The Phase 2 prompt, UX specification, all eight blueprint pages, ten current-UI references, Phase 1 preview, manifest, seed guide/input, source notes and acceptance checks were inspected. `reference-inspection/inspection.txt` records the asset review: all 22 assets match their manifest hashes/dimensions; all ten seed photo hashes match.

The original logo remains byte-identical: SHA-256 `ffaa9facf5c7aec4ca3311f026df769aea527fa37d2e7cdf0cee2b3881a53dae`. Its original artwork, colors and English subtitle are retained. The ivory/gold presentation reuses the homepage styling. Photo 07 is initially used for cover/hero; contained photographs preserve embedded marks and originals remain available to the lightbox.

The stable venture identity is `grove`; existing RO plot IDs, 143-parcel geometry, roads, parks, compass and original plan image are reused. There are 141 source records; parcels 142 and 143 remain unverified and unbookable. The actual local application still has its baseline 100 available plots after QA. Tests created purchases only in isolated databases. Raw source records, geometry and original plan have no Git changes.

The shared formatter displays square-yard values without decimals, while stored areas, numeric filters, paise prices and accepted schedules retain precision. Plot 12 displays 147 sq yd from 146.664254, with the unchanged simulated accepted price ₹10,34,251.30. Recorded base/rate and the rounding note replace misleading rounded multiplication equations.

## Persistence and access

Gallery originals, oriented display/thumbnail derivatives, metadata and audit attribution are stored transactionally in PostgreSQL, backed by the existing Docker database volume. No published blob URLs or browser-storage media lists are used. Sharp validates single-frame JPEG/PNG/WebP, up to 8 MiB and 20 megapixels. Captions/alt/category/order, draft/public state, cover/hero, replacement and archive use optimistic gallery revisions and idempotent operation IDs. Archive preserves seed keys so a routine rerun cannot resurrect an archived photo. Seed timestamps are actual import times; capture dates remain unknown.

All mutations require an authenticated admin/marketing account with an explicit venture assignment. Marketing receives no pricing, customer, payment, booking or role administration permission. Draft and archived media are protected at the byte-serving endpoint. Public metadata omits employee identity and audit details. Gallery reads refresh on focus/visibility and periodically; changed bytes use versioned URLs.

The customer adapter reuses existing booking, financial projection, instalment, sample-document, enquiry and support rules with server-validated customer identity. A locked PostgreSQL transaction recomputes availability and quote/plan before acceptance, then saves business state, operation outcome and audit together. Customers cannot provide another owner or a trusted price. Customer GETs have no business mutations. The browser retains only an opaque pending operation ID for uncertain-result recovery. Pre-purchase enquiries persist and are scoped to their owner. Public plot responses explicitly omit buyer identities/document references; the original source module is also redacted when delivered to the browser, without editing the source records on disk.

## Application checks

- `npm run check`: passed lint, 624 tests, TypeScript and Vite production build. See `check.txt`.
- `npm run test:server`: 24 passed, 0 failed, using isolated databases. See `server-check.txt`.
- `npm audit --json`: 0 vulnerabilities after updating the compatible transitive cross-spawn patch. See `dependency-audit.json`.
- `git diff --check`: passed; Git printed line-ending normalization warnings, not whitespace errors.
- Existing large simulation bundle still produces Vite's >500 kB advisory (approximately 773 kB minified / 199 kB gzip). The public page and portal use separate lazy-loaded chunks. No performance score is claimed.

## Gallery persistence checks

Database/API tests exercised seed reruns preserving edits/unpublication/archive, assignment and cross-venture denial, forged identity/CSRF rejection, corrupt/unsupported/oversized inputs, conflict detection, original bytes, responsive derivatives, edit/reorder/replacement/unpublication, fallback cover, and protected unpublished asset access. An employee signed in through HTTP, uploaded and published an additional test image; a separate anonymous HTTP client fetched it after a new application-service instance was created, with original bytes equal to the uploaded bytes.

Browser checks confirmed Employee Login opens the assigned gallery, and changing a seeded photo to Draft persisted across reload (9 published / 1 draft), then republishing restored 10 / 0. A signed-out visitor saw the seeded photos. The browser automation file chooser timed out and its native fallback also failed, so selecting/uploading a new file through the browser UI is **not verified**. That limitation does not invalidate the exercised HTTP upload path; it also must not be reported as a completed browser upload test.

## Customer-access and transaction checks

API tests verified ownership of purchases, payments, receipts, document submissions, support and pre-purchase enquiries; cross-customer IDs were rejected. Restricted/stale bookings, changed quotes, duplicate operations, competing allocations, storage rollback and lost-response recovery were exercised. Original booking payment is counted once and accepted totals/raw area remain unchanged. Repeated GETs did not increment the customer-state revision.

Browser QA completed public selection → Customer Login → three booking steps → confirmed isolated purchase. Plot 12 and the accepted amount remained consistent; the resulting overview showed ₹50,000 collected and ₹9,84,251.30 remaining, with currently due/overdue separate. Payments, sample-document checklist, registration and enquiry destinations were inspected. A pre-purchase enquiry was saved and displayed. Sign-out removed the private view. No real payments or communications occurred.

## Responsive and screenshot checks

Inspected 1440, 768, 390 and 320 pixel public widths with no horizontal page overflow. The customer view was also checked at 390. The mobile plot sheet, area facts, lightbox arrows/Escape/focus return, search for an unverified parcel, list/layout selection, reset, direct route/reload, not-found and browser Back were exercised. Browser Forward, exhaustive keyboard/assistive-technology review and actual print/PDF output were not separately rerun. Browser console errors were empty on the checked QA routes. This is not an accessibility conformance claim.

Screenshots in this directory:

- `venture-desktop.jpg` — venture introduction.
- `plot-layout-desktop.jpg` — mapped layout in the disposable fixture after its simulated booking (99 available there; actual application data remains unchanged).
- `gallery-desktop.jpg` — the actual local application's published gallery immediately below the layout.
- `plot-mobile.jpg` — actual local Plot 12 detail sheet at 390 pixels.
- `booking-review-mobile.jpg` — isolated review of Plot 13; this second plot was not booked.
- `account-desktop.jpg`, `account-mobile.jpg` — isolated customer's accepted Plot 12 purchase.
- `marketing-desktop.jpg` — isolated assigned employee gallery manager.

The temporary review tab/server/database were closed and removed. The actual website/API and database remain running.

## Changed files

Phase 2 additions: `server/phase2.sql`, `server/gallery.ts`, `server/journey.ts`, `server/seed-gallery.ts`, `server/review-phase2.ts`, `scripts/public-source.ts`, `src/domain/gallery.ts`, `src/components/VenturePage.tsx`, `src/components/VentureGallery.tsx`, `src/portal/CustomerJourney.tsx`, `src/portal/GalleryManager.tsx`, `src/phase2.css`, `tests/phase2-display.test.ts`, and this verification directory.

Phase 2 modifications: `package.json`, `package-lock.json`, `server/http.ts`, `server/migrate.ts`, `server/permissions.ts`, `server/service.ts`, `server/tests/database.test.ts`, `vite.config.ts`, `src/Website.tsx`, `src/main.tsx`, `src/hooks/useRoute.ts`, `src/domain/measurements.ts`, `src/portal/Portal.tsx`, `src/portal/api.ts`, `tests/river-source.test.ts`, `README.md`; components `PublicHomepage`, `RiverOaksMap`, `PlotBrowser`, `PlotSourceDetails`, `shared`, `Account`, `Campaigns`, `SalesWorkspace`, `Workspace`, `Receipt`, `QuotationView`, `DocumentSummary` and `RegistrationSummary`.

`working-tree.txt` and `tracked-diff-stat.txt` show the complete current uncommitted tree, including earlier Phase 1/startup work. They are not a claim that every listed file originated in Phase 2. Earlier branding, homepage and startup changes were retained.

## Unresolved data and service connections

1. Department synchronization remains incomplete: `rt_demo_journey` is server-owned simulated customer state using the existing domain engine. Existing browser-local departmental workspaces and their historical purchases are retained separately; they do not automatically see or update this server state. In particular, staff review/reply/registration/handover operations for these new server customer records need a server-authorized department adapter before an end-to-end staff/customer operational rollout. No unsafe automatic import or identity reassignment was attempted. Existing UUID reservations are also separate and retain their original behavior.
2. No live River Oaks availability/pricing feed, real payment gateway, document verification, bank submission, email/SMS notification or scheduled-visit service was added. Public contact actions open supported drafts; saving a local enquiry does not notify staff externally or schedule a visit.
3. Verified venture coordinates, approval references/documents, brochure, amenity completion evidence and photo capture dates were not supplied. The page provides truthful request paths and the existing original layout instead of inventing these facts.
4. New-file browser upload selection remains unverified because of the automation file-picker failure described above. HTTP upload/publication/persistence passed. Full OS reboot behavior was not tested during this pass.

Deployment remains a separate step. Preserve the existing database volume and environment files when running locally.
