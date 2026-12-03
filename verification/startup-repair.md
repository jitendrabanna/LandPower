# Local startup repair — 30 November 2026 (IST)

At inspection, PostgreSQL was healthy, but the website on 5183 and API on 5283 were stopped. The server database had zero accounts, customers, projects and reservations; no default customer password exists.

`Start-Radiant-Terra.cmd` now calls `scripts/start-local.ps1`. With Docker Desktop running and the existing setup files/dependencies present, it starts the project database, API and Vite in the background, checks readiness, and reuses healthy services. Occupied unhealthy ports produce a diagnostic instead of terminating an unrelated process. This is a local development launcher, not an installed Windows service or production deployment.

`scripts/local-login-origin.ts` and the Vite middleware redirect only GET/HEAD navigation for `localhost:5183/portal` to the configured `127.0.0.1:5183` login origin. Home/demo storage, API writes and foreign destinations are not redirected; server origin checks remain unchanged.

Verified:

- Launcher started the stopped API and website; a second invocation reused them.
- Both homepage aliases responded HTTP 200. Localhost portal navigation returned 302 to the configured portal, which returned 200.
- Proxied catalogue returned 200; an unauthenticated session lookup correctly returned 401.
- Browser rendered Customer or staff sign-in, then the New customer form with required Aadhaar and optional PAN. No account was submitted and no identity/credential was entered.
- `npm.cmd run check`: lint passed; 617/617 application tests passed; TypeScript and production build passed. The existing large-bundle advisory remains. Full output: `startup-repair-check.txt`.
- Two focused tests cover the local login redirect and its scope exclusions.

No business data, account, password, project, reservation or schema was created/reset. No Windows startup task was installed. Restart behaviour was checked by starting the stopped services and repeating the launcher; a full Windows reboot was not performed. PostgreSQL integration tests were not rerun because backend service/schema code was unchanged; their earlier DB-R01 evidence remains separate.
