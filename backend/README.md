# RewaRoutes Beta API — local development
This package is isolated from the existing v1 register. Its data is a separate
D1 database, and no migration or production deployment is performed.

Requires Node 22+ (tests use node:sqlite), npm, and local Wrangler.
```sh
cd backend
npm ci
cp .dev.vars.example .dev.vars
# Replace AUTH_SECRET with your generated 64-character hex value:
openssl rand -hex 32
npm run db:local
npm run staff -- create owner "Test owner" 9000000001
npm run staff -- create driver "Test driver" 9000000002
npm run dev
npm test
npm run check
```
Use fictional data only. There is no remote deployment command or production
D1 configuration. Staff CLI is local-only and prompts for a hidden password.
Registration is always customer-only. The API requires authenticated active
roles for business data and writes; a pending customer can only check account
state or log out. Passwords use salted PBKDF2-HMAC-SHA256 with 600,000 iterations,
following OWASP guidance. This deliberately does not reduce the work factor to
fit Cloudflare's free-tier CPU limit. Actual Worker CPU benchmark and a production
security review are mandatory before deployment. Session access tokens expire
after 15 minutes; rotating random refresh tokens are stored as hashes. Avoid
logging secrets or exporting customer data.

## Endpoints
- POST /auth/register, /auth/login, /auth/refresh; GET /me; POST /auth/logout.
- GET /customers, /customers/:id/history?from=&to=&offset=; GET /registrations,
  /drivers, /orders?day=.
- POST /commands with `{opId,kind,payload}`; POST /orders/bulk-assign with
  `{commands:[...]}` (atomic, 12 operations per maximum batch).
- GET /sync/bootstrap and /sync/changes?day=&cursor= (role/day scoped replacement
  snapshot, safe removal of reassigned orders); POST /sync/push.
- See src/validation.ts for command payloads and src/queries.ts for projections.

A command's UUID is a durable receipt; replay must have identical canonical
payload, command kind and actor. Invalid transitions and stale versions abort
the whole SQLite statement including receipt and associated ledger/outbox writes.
Bulk assignment is atomic for the supplied batch. Recurring generation uses
IST dates and unique customer/day keys; existing cancelled rows are retained.
Driver reads exclude financial data. Customer lookups are scoped to linked
profiles. All values are bound parameters; integer paise and actual recorded
rate are preserved.

## Deliberately not release-ready yet
Device token endpoints/FCM dispatcher and monthly bill notifications, ledger
void/correction workflow, owner-created legacy profiles and verified migration,
offline mobile integration, production auth benchmarking/rate-limit review,
real Android signing and end-to-end testing remain release gates. The full
scope is in ../plan-beta. Do not deploy this package or connect production data.
