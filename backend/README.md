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
FCM project setup, actual scheduled delivery/Android receipt testing,
owner-created legacy profiles and verified migration,
production auth benchmarking/rate-limit review,
real Android signing and end-to-end testing remain release gates. The full
scope is in ../plan-beta. Do not deploy this package or connect production data.

### Corrections, bulk assignment and FCM (development source)
- `order.bulk_assign` accepts one date, one active driver and up to 200 explicit
  {id,version} targets: the entire update and notification outbox commit or roll
  back together. Retrying its UUID cannot repeat changes.
- Owner correction commands `entry.correct_delivery`, `entry.correct_return`,
  `entry.correct_payment` and `entry.void` require current entry version and a
  reason. The original record stays in D1; delivery correction uses the original
  rate, and invalid return balances roll back. Voiding a delivery cancels its
  historical order, so a recurring occurrence is not regenerated.
- POST /devices/register and /devices/deactivate use the authenticated
  installation from the session, not user-supplied account/device IDs.
- FCM is disabled by default. Its scheduled handler is not configured in the
  local Wrangler file. An independently authorized deployment must supply
  FCM_ENABLED=true and FCM_SERVICE_ACCOUNT_JSON as a server-side Worker secret,
  then configure a short bounded schedule and Firebase project. Never commit a
  service account private key or real installation token. Notifications carry
  generic text, not personal details or balances; monthly totals are calculated
  live in the authenticated app. Delivery retries are per-device, with bounded
  leases and terminal failure for invalid tokens. FCM real sends/receipt on
  Android are unverified and must be tested with authorized synthetic devices.

The optional `npm run test:http` smoke uses real Wrangler/Workerd and actual
loopback HTTP against all migrations in a fresh temporary D1 store. It seeds
only fictitious test accounts and a prior-month ledger, checks auth/approval,
permission boundaries, actual HTTP delivery replay, dynamic bill totals and
corrections, and stops the Worker/cleans up afterward. It never deploys or
enables FCM. The branch CI uses the standard public GitHub-hosted Linux runner.
