# DB-R01 verification record

25 November 2026 IST. This records actual local verification, not a production approval or full D01–D13 migration claim.

| Check | Result / evidence |
| --- | --- |
| Existing build/lint/TypeScript | Pass; `customer-server-check.txt` |
| Existing domain/service tests | 615/615 pass, including seven new demo customer-directory tests |
| PostgreSQL integration | 17/17 pass; `server-database-tests.txt` |
| Database runtime version/account | PostgreSQL 17.12, `radiant_app`, non-superuser; `server-runtime-state.json` |
| Mandatory Aadhaar / optional PAN | Server validation test; browser save without PAN and with PAN |
| More than two customers | Integration creates multiple independent records; no roster limit |
| Staff new/existing selection | Browser new-customer save; service lookup and existing-owner reservation tests |
| Customer registration/sign-in | Browser self-registration and reload; service password sign-in and session tests |
| Single-use customer activation | Integration pass; expiry enforced in query; no automated message delivery |
| Raw identifier protection | AES-GCM round-trip/field binding, randomized ciphertext, masked DTO and absent-raw-value assertions |
| Password protection | Salted scrypt tests and negative password check |
| Anonymous / cross-customer / staff-only checks | Integration rejects directory, project mutation, wrong owner and foreign outcome lookup |
| CSRF and origin | HTTP tests reject missing CSRF/cross-origin requests; HttpOnly/SameSite cookies asserted |
| Rate limiting | Persisted limit test passes |
| Reservation allocation race | Two customers, one plot; one success and one saved reservation |
| Double action / replay / changed payload | Same operation gives original result; changed payload conflicts; no duplicate allocation |
| Stale price/version and stored status conflict | Rejected; allocation remains authoritative |
| Actual database write failure | Injected audit trigger failure rolls back plot, reservation and outcome together |
| Uncertain-result recovery | Committed result returned; absent-operation tombstone blocks delayed original |
| Access revision / reactivation | Old sessions remain invalid after access restoration; fresh lower-role outcome rejected |
| Runtime privilege | Cannot UPDATE/DELETE immutable operation/audit records; not DB owner/superuser |
| New projects/plots | Created through normal browser forms in isolated fixture |
| Persistence | Browser reservation survives reload and is scoped to its owner |
| Browser layout | Desktop and 390px width checked; no horizontal overflow; no console errors observed |
| Actual portal entry | `/portal` loaded through Vite/API proxy with truthful sign-in form and required/optional fields |
| Schema repeat | Repeated checksummed migration completed; empty runtime records unchanged |
| Previous delivery preservation | D13-R02 archive SHA-256 unchanged: `12dc608dc77ac5787679adf87c56c83fbb41fb76d17c16b1a10f587adda53816` |
| Real records | Zero runtime accounts/customers/projects/reservations after verification; test data isolated |
| Secrets packaging | `.env*`, database contents, node_modules, caches and private fixtures excluded from checkpoint/archive |
| Runtime advisory scan | npm audit reported zero runtime vulnerabilities at check time |

Browser screenshots use fictional names and an isolated database. No real identity numbers or credentials were collected. Test input values are not claims of government-issued valid identities.

**Not run / not implemented:** public deployment, HTTPS reverse-proxy verification, email/phone verification, production password recovery, MFA, payment settlement/receipts, reservation confirmation/cancellation/expiry, data import, department-wide database conversion, backup/restore drill, key rotation and load/penetration testing. Cross-tab session invalidation and dirty-input guards are implemented; a dedicated automated multi-browser race suite has not been run. These are not covered by the passing test count. See `SERVER-BOOKING-HANDOFF.md` for scope and next work.
