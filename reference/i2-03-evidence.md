# I2-03 factual review — 11 December 2026 (IST)

Internal project: M_Inoficia_RL. Public brand: Land Power. Inventory ID `grove`; phase key `river-oaks-phase-2`.

## Published source association: phase2-rera-2026-12-11

- Existing repository asset `public/assets/river-oaks-phase-ii.png` is an unchanged 899 × 1599 photograph titled RIVER OAKS PHASE-II. Its plot sequence matches the existing 143 image-coordinate parcels and stable RO IDs. It is a public layout reference, not a survey or current status source.
- User supplied an official AP RERA search result checked on 11 December 2026: RIVER OAKS PHASE 2, P01190103045, application 150922125548, promoter ORIENTAL SYNTHESIS TOURISM AND INFRASTRUCTURE DEVELOPMENT PRIVATE LIMITED, Ragolu village / Srikakulam mandal and district. This is the basis for the address/promoter association, not the corporate header.
- Official AP RERA indexed QU Status Report independently identifies the same number and project: https://rera.ap.gov.in/rera/DOCUMENTS/Notice/QU%20Status%20Report.pdf . The indexed text contains historical validity dates. No current validity, extension, completion, ownership or legal-status conclusion is drawn from it. Direct PDF retrieval failed during this review; no downloaded certificate is claimed.
- Official search: https://rera.ap.gov.in/RERA/Views/Reports/ApprovedProjectSearch.aspx . The page opened, but interactive re-search did not return a usable result during this run (site JavaScript errors). Do not describe this as a newly completed register verification. Public UI provides the exact number and official search URL, with a current-validity caveat.
- Public config publishes only location, registered project, registration number and promoter. No postal code, active-registration badge, certificate expiry/extension or completion date is published. Application reference remains internal.

## Withheld candidates and exact missing evidence

| Candidate | Evidence examined | Missing evidence / decision |
|---|---|---|
| SUDA LP No. 44/2019 | User's generic River Oaks Ragolu brochure | Readable underlying approval and schedule/layout explicitly linking LP44/2019 to this Phase-II inventory. Withheld. |
| River Oaks Layout Google destination | User screenshot and https://www.google.com/maps?cid=14177012475731836651 | Owner confirmation that this point is the visitor entrance of the exact Phase-II site; verified entrance coordinates. CID/plus code alone is insufficient. Withheld from public DTO. |
| Geographic parcel polygons | `src/data/riverOaksPlan.ts`, original photo, existing measurement references | Only perspective image pixels exist. Need owner survey/CAD/GIS/georeferenced layout, CRS, phase bounds, stable plot-ID mapping, and independent check points. No visual alignment/tracing/rectangle transformation attempted. |
| GEMS | https://gems.edu.in/wp-content/uploads/2019/09/ANTI-RAGGING-COMMITTEE-20189-2020.pdf (institutional historical Ragolu address; indexed source, direct retrieval failed) | Exact entrance/destination and practical relationship to the confirmed Phase-II entrance. No distance/time published. |
| Srikakulam Road railway station | https://srikakulam.ap.gov.in/how-to-reach/ | Confirms station; the page's city distance is NOT a venture distance. Need confirmed venture entrance and appropriate route/destination. Withheld. |
| Srikakulam APSRTC bus station | https://apsrtc.ap.gov.in/Bus_Stations.php; indexed official https://www.apsrtc.ap.gov.in/Tenders/Annexure_1A.pdf | Main page could not be retrieved. Need exact passenger entrance and venture association; no distance/time published. |

No map key was configured in the inspected environment; only presence was checked. No credentials were copied, issued, logged or published. No Google imagery was downloaded, traced or stored. No institution's reviews/hours/ratings were copied.

## Adding reviewed geography later

Extend the existing `grove` entry in `src/config/venturePublicFacts.ts`; do not add another venture or alter business snapshots. Set `publication: PUBLISHED` only after review, with an evidence identifier linked to this record. Confirmed geometry uses EPSG:4326 WGS84 `[longitude, latitude]` coordinates. Supply closed rings and an interior label point per stable inventory ID, finite phase bounds, source, revision, checkedAt and an independentCheck note. This note records a real spatial review; merely filling it is not evidence of accuracy.

CAD/local coordinates must be transformed offline using documented CRS/control points and independent checks; this increment does not guess transformations. Duplicate/unknown/foreign plot IDs or invalid coordinates reject the overlay. Missing shapes are reported by the validator and remain available in the plan/list. No browser-measured area changes inventory. Confirmed entrance is independent of parcel geometry.

Google integration references: https://developers.google.com/maps/documentation/javascript/shapes ; https://developers.google.com/maps/documentation/javascript/load-maps-js-api ; https://developers.google.com/maps/api-security-best-practices ; https://developers.google.com/maps/documentation/javascript/policies . No DrawingManager, image GroundOverlay, Places/Routes billing, or geolocation is introduced.
