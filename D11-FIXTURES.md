# D11 controlled fixture requirements

Section 13 supplied by the user; verified at D11-R01 using isolated fictional fixtures and existing services/evidence conventions. Money is stored as exact integer paise; amounts below are INR. No runtime shortcut or alteration of the user's saved dataset was used. Actual results: [numeric JSON](verification/d11-numeric-fixture.json), [purchase CSV](verification/d11-fixture-purchases.csv), [43 focused tests](verification/d11-focused.txt). Reproduce with `node scripts/verify-d11-fixture.ts` and `node --test tests/management-*.test.ts`. Actual non-IST browser overrides remain unrun; controlled Node timezone cases pass.

## Main fixture

Capture on 24 November 2026 in IST. One venture, seven plots, three legitimate confirmed purchases.

| Purchase | Accepted sale | Original booking payment | Confirmation/payment time | Later payment | Schedule/evidence |
| --- | ---: | ---: | --- | --- | --- |
| A | 10,00,000 | 50,000 | 1 November 2026 | Valid 1,90,000 on 10 November | 20/20/30/30 of the 9,50,000 remainder; rows below |
| B | 2,00,000 | 50,000 | 20 October 2026 | None | Valid legacy purchase without an accepted schedule |
| C | 3,00,000 | 50,000 | 2 November 2026 | Successful instalment evidence with missing/mismatched allocation or receipt | Original confirmation and accepted value independently valid; complete financial projection unavailable |

| A's accepted row | Amount | Due date (IST calendar date) | Evidence |
| --- | ---: | --- | --- |
| 1 | 1,90,000 | 2026-11-01 | Paid by the valid 10 November collection |
| 2 | 1,90,000 | 2026-11-11 | Unpaid |
| 3 | 2,85,000 | 2026-11-24 | Unpaid |
| 4 | 2,85,000 | 2026-12-01 | Unpaid |

A: collected 2,40,000; outstanding 7,60,000; currently due 4,75,000; overdue 1,90,000; due today 2,85,000; future outstanding 2,85,000.

B: collected 50,000; outstanding 1,50,000; due/overdue timing unavailable. Its balance is not classified as future.

C: keep the purchase and accepted value; exclude its known deposit from financial subtotals because the complete financial evidence is unavailable.

| Current metric | Expected result | Coverage |
| --- | ---: | --- |
| Confirmed purchases | 3 | Three legitimate bookings |
| Accepted sale value | 15,00,000 | 3/3 |
| Verified collected subtotal | 2,90,000 | 2/3 |
| Outstanding subtotal | 9,10,000 | 2/3 |
| Accepted value of the same complete-financial cohort | 12,00,000 | A and B only; equals 2,90,000 + 9,10,000 |
| Currently due subtotal | 4,75,000 | 1/3 |
| Overdue subtotal | 1,90,000 | 1/3 |
| Due today subtotal | 2,85,000 | 1/3 |

For activity from 1 through 24 November 2026 inclusive in IST:

- Confirmed bookings: A and C; two rows; accepted value 13,00,000 with 2/2 value coverage.
- Verified collections: A's 50,000 booking payment and 1,90,000 later payment; two payment rows totalling 2,40,000.
- B's valid payment is outside the period. C's complete financial evidence fails, so exclude its payments and disclose the affected-purchase coverage.
- Current collected remains 2,90,000; it measures a different population/time basis from period collections.

## Inventory and joined populations

| Plot | Recorded status | Allocation |
| --- | --- | --- |
| A's plot | Available | Confirmed purchase A; deliberate status/allocation conflict |
| B's plot | Booked | Confirmed purchase B |
| C's plot | Booked | Confirmed purchase C |
| Seeded Booked plot | Booked | No confirmed purchase |
| Other available plot | Available | Unallocated and genuinely bookable |
| Held plot | Held | Not bookable |
| Restricted plot | Restricted | Not bookable |

Expected: seven plots, one Available to book, one overlapping allocation/status conflict. Recorded counts: Available 2, Booked 3, Held 1, Restricted 1. The seeded Booked plot contributes no purchase, accepted value or collection.

Attach two legitimate bank referrals and three genuine support requests to A without increasing purchase/value counts. Support states: In progress, Resolved, Closed. Expected open work 1, awaiting customer decision 1, closed 1, even with several resolution cycles on the first request.

## Additional isolated cases

- Valid INR 40,000 sale fully covered by its original booking payment; separately, one paise outstanding is not settled.
- Replace a Required document after a valid fully paid purchase has recorded registration and handover. Current readiness changes; frozen historical completion remains.
- Enquiry acquisition campaign A, accepted booking offer B, later explicit booking link, followed by campaign rename/venture move. Preserve separate historical attribution and current relationship counts.
- Supported D08 same-bank alias collision retains both referral IDs.
- Missing event timestamps, invalid date ranges, and IST midnight rollover.
- Section 8 boundary: 23 November 2026 IST is [2026-11-22T18:30:00Z, 2026-11-23T18:30:00Z). Test just before, exactly at and just after both boundaries with IST, Dubai and UTC browser timezones; report any unavailable check honestly.
- Change source data between capture, card drill-down and export. All accepted-snapshot results stay coherent until explicit successful Refresh.
- CSV benign formula-like text, full-width operators, leading controls, commas, embedded quotes and newlines. No external formula URLs or executable payloads are needed.
