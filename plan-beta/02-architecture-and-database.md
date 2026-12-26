# Minimal architecture and database (proposed)

```text
                 one Expo Android APK
  Owner / Driver                           Customer
  SQLite + durable local outbox            HTTPS + read-only cache
            | sync push/pull                | login, order, history
            +---------------+---------------+
                            |
                  Hono API on Cloudflare Workers
                 auth | orders | register | sync
                            |
                    D1 canonical SQLite DB
                            |
             simple scheduled jobs/outbox --> FCM
```

No web frontend or separate VM. Start one small backend package in existing repo, validate TypeScript DTOs with Zod; use current register model/calculation functions where practical. Single business from server config, no customer-supplied tenant ID. Keep a fixed business ID or future mapping convention only if needed for later migration; no business management or memberships table now. Owner and driver accounts CLI-provisioned; customer registration always creates pending customer (auto-assigned company).

## Draft cloud tables (8 core tables; names provisional)

| Table | Fields / constraints |
| --- | --- |
| users | id PK, name, normalized mobile unique, password_hash, role owner/driver/customer, state pending/active/disabled, version, timestamps. Role never accepted from registration payload. |
| customers | id PK, user_id nullable unique, name, mobile nullable for imported old profile only (new mandatory), address, rate_paise default 4000, default_qty, opening_held, active, schedule frequency daily/alternate/weekly/custom, start_day, weekdays mask, version, timestamps. Use customers existing stable IDs. One schedule per customer in Beta. |
| orders | id PK, customer_id FK, day YYYY-MM-DD IST, qty, type recurring/emergency, status pending/confirmed/assigned/delivered/cancelled/rejected, assigned_driver_id nullable, created_by/confirmed_by/delivered_by, timestamps, version. Unique recurring (customer_id, day), preserve cancellation of occurrence as skipped row. Idempotent op_id for one-off creates. |
| entries | id PK, customer_id, order_id nullable, day, kind delivery/return/payment, qty, returned, rate_paise, amount_paise, payment_mode cash/upi/unknown old only, legacy_paid nullable, recorded_by, void/correction info, version, timestamps. Unique active fulfillment per order. Immutable historical rate. |
| sessions | id, user_id, hashed refresh token, expiry/revoked_at, device, refresh family; short-lived signed access token. |
| device_tokens | user_id, device_id, native FCM token, active, last updated; unique installation/token, deactivate/reassign on logout or rotation. |
| sync_changes | monotonic seq, entity type/id, version, operation id, actor, tombstone, timestamp; scoped deltas and idempotency marker or command receipt. |
| notification_outbox | recipient, unique event key, type, referenced order/period, status, attempts, next_attempt_at, sent_at (not a bill table). Durable retries. |

Proposed indexes: users normalized mobile; customers mobile/name/active; orders (day,status), (assigned_driver_id,day,status), (customer_id,day); entries (customer_id,day), unique order fulfillment; sync seq; notification status/next attempt. Use integer paise/qty, UTC timestamp, IST business day; parameterized SQL, FK/CHECK constraints, version compare-and-set. Scope all driver queries to assignments; all customer queries to authenticated linked customer. No cross-account data despite shared DB. Settings: default charge config constant, supplier name/contact/UPI ID single-business configuration (server provided; editable persistence can be added as a one-row settings table only if required). Historical financial data never rewritten silently.

## APIs (draft, minimal)

Public: POST /auth/register (4 fields, pending), POST /auth/login, POST /auth/refresh; private /auth/logout, GET /me.
Owner: GET /registrations?status=pending, POST /registrations/:id/approve or reject; customers list/edit rate/schedule; GET /drivers; POST /orders/:id/assign, POST /orders/bulk-assign; order accept/reject, deliver/return, payment record/correction, bill/history/summary.
Customer: own summary/history/bill, create emergency order, cancel non-delivered order, schedule/skip.
Driver: GET /orders/assigned, mark assigned delivery/return; no financial/admin APIs.
Staff offline: GET /sync/bootstrap, /sync/changes?cursor=, POST /sync/push commands.
Push: POST /devices/register, /devices/deactivate.

Never expose privileged creation/reset over public API. Owner approve action needs online confirmation; offline UI must not display approval successful before server commits. Short-lived auth access token + rotated refresh token in Expo SecureStore, not SQLite; session hashes on server. Staff CLI creates accounts and resets passwords with masked interactive input; no public reset/SMS, revoke old sessions. Customer approval verifies person without OTP; duplicate existing number never auto-links history. Secure reviewed password KDF, rate limit login/register; Workers Free CPU feasibility must be tested without weakening hashing; if necessary agree managed auth or affordable tier instead. No secrets or real data in repo.
