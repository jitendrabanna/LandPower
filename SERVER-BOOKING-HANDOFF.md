# Database customer and booking extension — DB-R01

25 November 2026 IST. Client: **Radiant**. Developer: **Inoficia**. Internal project: **M_Inoficia_RL**. Existing package: **radiant-terra-demo**.

**Radiant Terra** · **Real Estate & Communities** · **Your next chapter starts here.**  
**Designed & developed by Inoficia.**

## What is implemented

The existing React application now has an authenticated PostgreSQL customer/booking path at **http://127.0.0.1:5183/portal**, reached using **Customer / staff sign-in** in the existing header.

- Customers create their own account, sign in and reserve a plot for themselves. A customer cannot search other customers or choose another owner.
- Authorised booking staff sign in, choose **Select existing customer** or **New customer**, and reserve for that customer. There is no two-customer limit.
- Full name, email, mobile and **Aadhaar No. are required**; **PAN No. is optional**. Aadhaar/PAN are encrypted on the server with AES-256-GCM and field/customer binding. A separate keyed HMAC provides Aadhaar duplicate checking. Only masked identifiers are returned by APIs; identity values are absent from operation results and audit records.
- Staff-created customers can receive an explicit, single-use activation code, valid for 24 hours. Staff share it privately; no email/SMS delivery is claimed. Knowing an existing email or Aadhaar does not claim that account.
- Project administrators can add multiple server projects and plots. IDs are UUIDs, not the demo's two hard-coded venture IDs. Prices are validated as exact positive INR and stored as integer paise.
- A reservation atomically locks allocation, freezes the displayed price/context, records its actor and saves a stable reference. Competing reservations cannot allocate one plot twice. Server-side constraints and transaction checks remain authoritative.
- Saved state is **Awaiting payment verification**. This path does not charge money, invent a payment receipt or turn a reservation into a financially confirmed purchase.
- Both password sign-in and logout work. Passwords use salted scrypt (N=32768, r=8, p=3). Sessions use random tokens, server storage, expiry, HttpOnly/SameSite cookies, CSRF and exact origin checks. Production configuration requires HTTPS and Secure cookies. Sign-in attempts are rate limited in PostgreSQL.
- Lost-response recovery returns the existing committed outcome or records a cancellation tombstone that prevents a still-delayed original from committing. The browser retains only an account-scoped operation ID, not identity input, in sessionStorage. Database errors never claim successful saves.
- Browser session changes notify other portal tabs; stale reads are discarded and private component state is cleared. Current server account activity/access revision is checked at protected boundaries.

The original demo booking form also supports saving/selecting additional **fictional** customers, mandatory demo Aadhaar and optional demo PAN. It stores only masked identity references/digests. **Do not enter real identity data in the Demo website.** Its profile selector is still simulated access.

## Exact startup

Requires Node 24.12+, npm and running Docker Desktop. Verified with Node 24.18.0 / npm 11.16.0 / PostgreSQL 17.12. The database uses only localhost:5483, the API localhost:5283 and the existing Vite site localhost:5183. Existing MSOL containers and port 5173 are untouched.

On a newly extracted copy:

```powershell
cd 'D:\Radiant Terra\radiant-terra-demo'
npm ci
npm run server:setup
npm run db:start
npm run db:migrate
npm run server:staff
```

`server:setup` generates unique local secrets once and refuses to overwrite existing configuration. On this machine it has already run; **skip it here**. The database and migration are already installed. `server:staff` creates a real server staff login interactively; enter your chosen login, display name, `admin` (project administration and bookings) or `sales` (customer/booking work), and a hidden password of at least 15 characters. No production/default staff password has been installed. Demo profiles do not grant server access.

In one terminal:

```powershell
npm run server:start
```

In a second terminal:

```powershell
npm run dev
```

Open **http://127.0.0.1:5183/portal**. The empty real-record database is intentional. Add reviewed project/plot data as an administrator, then use customer or staff sign-in. Do not recreate fictional review fixtures in the real database.

Keep `.env.server` and `.env.database` private. They contain database credentials and independent encryption/lookup keys, are excluded from source/archive delivery, and must not be placed in `VITE_*` variables. Losing the encryption key prevents recovery of protected identity values. For deployment, separate the migration-owner credential from the runtime environment; the running application needs only its restricted `DATABASE_URL`, identity keys, origin and port. Back up the database and keys separately under controlled access. No automatic backup, key rotation or restore drill is claimed in this increment.

The Node server can serve `dist` behind an HTTPS reverse proxy with `NODE_ENV=production` and the exact HTTPS `APP_ORIGIN`. No public deployment or proxy/TLS setup was performed. `npm run preview` alone is a static Vite preview, not the database application.

## Review walkthrough

1. Open `/portal`. Select **New customer** to inspect mandatory Aadhaar and optional PAN. A staff-created customer uses **Activate account** instead of attempting to register the same email again.
2. Sign in with a server `admin` account. In **Projects & plots**, save a project, then an Available plot with its own price and area. Add another project if needed; no fixed venture count applies.
3. Open **Browse & reserve**, select the project and **Review & reserve**. Choose **New customer**, save their details, and inspect masked Aadhaar/PAN. Saving the customer does not reserve the plot.
4. Check the explicit reservation confirmation and **Confirm reservation**. Inspect the reference and **Awaiting payment verification** status in **Reservations**.
5. For another available plot, choose **Select existing customer**, search by name/email/mobile and explicitly select the correct result. Customer IDs/relationships govern the save.
6. Sign out. Sign in as a customer or create their own new account. Only that customer's identity and reservations appear; there is no customer directory or project administration control.
7. For a customer created by staff, **Create customer activation code**, share the code privately, and have the customer set their own password through **Activate account**. The code expires or is consumed once.
8. Reload and sign in again to verify persistence. Inspect the isolated automated evidence for races, access rejection, rollback and recovery; do not manufacture failures in real records.

## Actual verification

- `npm run check`: lint, all **615 existing/local-demo tests**, TypeScript and production build pass. Existing large demo bundle warning remains; portal code is a separate lazy chunk.
- `npm run test:server`: **17/17 isolated PostgreSQL tests** pass, using the actual restricted runtime grants. Each run creates a uniquely named `radiant_test_*` database and removes only that database afterward.
- Runtime dependency advisory check: `npm audit --omit=dev --audit-level=moderate` reported **0 vulnerabilities** at verification time. This is not a security certification.
- Browser: staff sign-in; project and two plots created through forms; new customer saved with PAN omitted; staff reservation; customer self-sign-up with optional PAN supplied; customer-owned reservation; reload persistence; no other customer's reservation shown. No browser JavaScript errors observed. 390px layout had no horizontal overflow. Test records were in an isolated `radiant_review_*` database.
- Screenshots: [staff reservation](verification/server-staff-reservation.jpg), [customer review](verification/server-customer-booking.jpg), [mobile](verification/server-customer-mobile.jpg).
- Acceptance evidence: [verification report](verification/database-acceptance.md); [blank installed customer form](verification/server-new-customer-form.jpg).
- Logs: [application checks](verification/customer-server-check.txt), [database checks](verification/server-database-tests.txt).
- D13-R02 archive remains untouched. Demo storage identity remains `radiant-terra-demo:v1`. No real records were imported, no Demo reset ran, and no D01–D13 financial/department evidence was manufactured by server operations.

## Boundaries and remaining production work

This is a **working local database-backed customer/reservation increment**, not a completed migration of all D01–D13 workflows or a declaration of production readiness. The existing D02–D13 departmental screens, accepted demo purchases, campaigns, plans, documents, collections, banks, registration, support, reports, CMS and demo administration still use their existing browser store. The portal does not silently write them or present server reservations as their confirmed purchases.

Before offering a unified live platform, the remaining department workflows need server-backed contracts, reviewed real catalogue/import mapping, verified-payment integration or reviewed collection evidence, and a reservation-to-confirmed-purchase workflow. Real payment collection, reservation cancellation/expiry, production email verification/password recovery, MFA, operations monitoring, deployment, TLS, retention policy, key rotation and backup/restore verification are not implemented or claimed. Staff provisioning is a local IT command; D13's simulated staff editor cannot administer server accounts.

Aadhaar's 12-digit syntax and PAN's 10-character pattern are format checks only; there is no UIDAI/PAN verification. Mandatory Aadhaar is this requested application rule, not a claim of a universal legal requirement. Local review used fictional values only. Identity collection/retention policy and launch approval must be settled before real customer onboarding.

## Files and architecture

| Area | Location |
| --- | --- |
| Relational tables and constraints | `server/schema.sql` |
| Checksummed additive schema / runtime grants | `server/migrate.ts`, `server/permissions.ts` |
| Current server auth, transactions, lookup, reservations, replay | `server/service.ts` |
| Request boundary, sessions, origin/CSRF, static serving | `server/http.ts` |
| Input validation, password hashes, identity encryption | `server/security.ts` |
| Local DB/server configuration | `compose.database.yml`, `server/setup.ts`, `server/config.ts` |
| Customer/staff screens | `src/portal/Portal.tsx`, `src/portal/api.ts`, `src/portal/portal.css` |
| Demo-only customer form and service | `src/components/BookingCustomer.tsx`, `src/services/mockCustomerService.ts` |
| Database verification | `server/tests/database.test.ts` |

Database design follows [node-postgres transaction guidance](https://node-postgres.com/features/transactions). Password/session/identity boundaries follow [OWASP password guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [cryptographic storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html). PostgreSQL 17.12 was checked against the [supported-version table](https://www.postgresql.org/support/versioning/). These references inform implementation; they do not certify it.

Precise checkpoint: **CHECKPOINT-DB-R01.json** (SHA-256 file manifest; this workspace has no Git repository). Stop for review of this extension. No next planned module has been started.
