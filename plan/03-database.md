# D1 database design (proposed low-level schema)

This is a schema contract, not an executed migration. Preserve the existing register's integer paise accounting and original IDs. The earlier nine-table sketch plus sessions expands with explicit memberships and durable notification outbox; do not create a bill table. Twelve proposed cloud tables. Local replica adds its own outbox and cursor, not exposed as public tables.

## Shared conventions

- IDs TEXT generated UUID/ULID (existing stable IDs retained/mapped); UTC ISO timestamp fields or integer Unix milliseconds consistently, date-only business day as YYYY-MM-DD IST. Never derive day from client timezone. Store all money integer paise and quantities integer nonnegative. Every tenant-owned record has business_id; indexed composite foreign keys enforce ownership; use uniqueness on (business_id,id) where referenced.
- `created_at`, `updated_at`, `version` (positive integer increment on mutating commands), optional `archived_at` on mutable entities. Audit actor IDs for state-changing operations. No hard delete of accounting history; reversible corrections with audit. All writes server-validated, no client-supplied roles, rate, amount due, timestamps or tenant authority.
- SQLite foreign keys enabled during migration and verified in tests. Use CHECK/UNIQUE and partial unique indexes where practical. D1 migrations append-only; test with realistic synthetic data.

## 1. businesses

| Column | Type / rule |
|---|---|
| id | TEXT PK |
| name, area | TEXT required, sanitized public directory values |
| phone | TEXT optional business contact |
| upi_id | TEXT nullable validated identifier |
| active | INTEGER boolean default 1 |
| timezone | TEXT default Asia/Kolkata (MVP fixed) |
| created_at, updated_at, version | metadata |

Index (active,name), optionally normalized search name/area. Directory returns only public display name/area/id, not finances/owners/private contacts.

## 2. users

id PK; mobile_e164 TEXT unique, normalized +91 format; name TEXT; password_hash TEXT (encoded algorithm and parameters; use reviewed KDF, no plain text); global_role TEXT nullable CHECK (null or admin); status pending/active/disabled; created_at, updated_at, version. No phone-based login for migrated records with blank numbers until genuine account exists. Optional users should not conflict with customer records. User scope determined by memberships, not by selected UI role. Account identity uniqueness global; MVP one customer supplier selection; multi-supplier user workflow out of scope.

## 3. business_memberships

id PK, business_id FK, user_id FK, role CHECK owner/manager/delivery_staff/customer, active boolean, created_at/updated_at/version. UNIQUE(business_id,user_id); index(user_id,active), (business_id,role,active). Admin is a global role not a business membership. Multiple staff and owners allowed within one business. No self-grant roles.

## 4. customers

id PK, business_id FK, user_id nullable FK (one login link per business; only controlled registration/migration can attach), name, mobile_e164 nullable, address TEXT single, rate_paise INTEGER default 4000, default_qty INTEGER positive, opening_held INTEGER >=0, active, registration_status CHECK pending/approved/disabled, created_at, updated_at, version. UNIQUE(business_id,user_id) for linked records and partial UNIQUE(business_id,mobile_e164) WHERE non-null (normalize placeholders to NULL). Do not expose pending/other customer history. Index (business_id,active,name), (business_id,user_id). Optional existing customers remain manageable without login.

## 5. schedules

id PK, business_id, customer_id, frequency enum daily/alternate/weekly/custom, start_day, end_day nullable, weekdays_mask integer 0–127 (custom nonzero), qty positive, active, created_by, created_at, updated_at, version. Weekly/alternate anchored at start_day, custom bits Sunday=0 etc. One current active schedule per customer using partial unique index; old schedules remain ended rather than overwritten if history matters. Enforce valid date ordering. Index(business_id,active,customer_id).

## 6. schedule_exceptions

id PK, business_id, schedule_id, customer_id, day, mode skip/quantity, quantity nullable (required positive for quantity), reason optional, actor_id, timestamps/version. UNIQUE(business_id,schedule_id,day). Verify same business/customer as schedule; changes affect specific date only. No retroactive edits of delivered dates.

## 7. orders

id PK, business_id, customer_id, schedule_id nullable, requested_day, order_type recurring/emergency (one-off outside schedule), requested_qty positive, status pending/confirmed/assigned/delivered/cancelled/rejected, assigned_user_id nullable, requested_by, confirmed_by, delivered_by, cancellation_by, rejection_reason nullable, delivered_at/cancelled_at nullable, created_at, updated_at, version. Recurring row deterministic unique on (business_id,schedule_id,requested_day) WHERE schedule_id IS NOT NULL. Emergency idempotency from operation UUID; repeated legitimate requests can have distinct IDs. Index (business_id,requested_day,status), (business_id,assigned_user_id,requested_day,status), (business_id,customer_id,requested_day). Terminal states must not transition except explicit manager correction with audit. Keep order request distinct from actual ledger entry.

## 8. entries (source of truth for money and campers)

Preserve `src/register/model.ts` semantics: delivery can include returned quantity, return-only entries, payment entries. Existing customer ID, entry ID, original day, actual rate, old paid/unpaid flag, corrected flag survive migration where applicable. Proposed fields:
id PK; business_id; customer_id; order_id nullable; kind delivery/return/payment; day; qty INTEGER; returned INTEGER; rate_paise INTEGER; amount_paise INTEGER; payment_mode cash/upi/unknown nullable (unknown only for old records); legacy_paid flag nullable; recorded_by user; status active/voided; reverses_entry_id nullable; corrected/reason; server timestamps/version. Delivery requires qty >0, payment amount=0; return requires returned>0 and qty/rate/amount=0; payment requires positive amount, qty/returned/rate=0. Unique (business_id,order_id) for active delivery per order; multiple delivered orders per customer/day allowed ONLY if explicitly extending v1 single-delivery/day invariant, or aggregate as one daily row with individual fulfillment linkage. Decide exact projection in migration tests. Exclude voided/reversed entries correctly; no fake payment date for legacy paid. Index (business_id,customer_id,day), (business_id,day,kind), (business_id,order_id). Use transaction guards for nonnegative held stock on corrections across dates. Payment amount never directly edits outstanding balance.

## 9. sessions

id PK, user_id FK, refresh_token_hash UNIQUE, created_at, expires_at, last_used_at, revoked_at nullable, device_id nullable (installation ID), token_version/family. Never store raw refresh tokens or access JWT in DB. Index(user_id,revoked_at). Rotate refresh token on every successful refresh, atomic compare-and-update, detect replay, revoke family. Access tokens short-lived signed claims, subject + session id, verify expiry and current DB permission for sensitive actions.

## 10. device_tokens

id PK, user_id FK, device_id stable random installation ID, platform android, fcm_token TEXT unique (raw token needed only by trusted backend to send), active boolean, created_at, updated_at, last_success_at nullable. UNIQUE(user_id,device_id). Reassign token on authenticated device account switch atomically, deactivate on logout/unregistered FCM response, update on rotation. Index(user_id,active). Do not conflate with auth access token; never return other users' push tokens to API callers.

## 11. sync_changes

Monotonic server change sequence INTEGER PRIMARY KEY AUTOINCREMENT, business_id, entity_type, entity_id, operation upsert/delete (tombstone), entity_version, operation_id nullable, actor_id, occurred_at. UNIQUE(business_id,operation_id,entity_type,entity_id) where appropriate; a separate command receipt or unique root command marker may be needed when a command modifies multiple rows. Index (business_id,seq) plus entity access filtering. Do not publicly expose raw full-tenant event payload to staff/customer; server projects role-scoped rows and revocation/tombstones. Keep minimal audit payload with protected access. Define retention and rebootstrap if cursor too old.

## 12. notification_outbox

id PK, business_id, recipient_user_id, event_key TEXT, type order_requested/order_confirmed/order_rejected/order_cancelled/delivered/monthly_bill, related_order_id nullable, period_start nullable, status pending/sending/sent/retry/dead, attempts INTEGER, next_attempt_at, lease_until nullable, last_error_code nullable, created_at, sent_at. UNIQUE(business_id,recipient_user_id,event_key). Index(status,next_attempt_at); per-device receipt/retry delivery handling may use additional child rows if necessary, not a bill storage table. Store reference and minimal non-sensitive data, compute live bill on use. Schedule delivery is at-least-once; outbox dedup plus Android notification tag. Don't assume FCM accepted = actually shown.

## Relationships and indexes

business 1:N memberships, customers, orders. user 1:N memberships/sessions/device_tokens. customer 1:N schedules, orders, entries; schedules 1:N exceptions/recurring orders; order to one active delivery fulfillment. Cross-tenant foreign keys (business_id, foreign_id) are mandatory. Inspect EXPLAIN QUERY PLAN for hot queries; avoid full-table scans. Paginate customer directory, order list, sync feed. D1 quotas and data retention in operations plan. 

## Local SQLite design

Keep existing register and backup as migration source. New role-scoped replica tables mirror relevant DTO fields; `local_outbox` (op_id, business_id, actor_id, entity_id, command JSON, base_version, local state, retry_at, error); `local_sync_meta` (account scope, cursor, last success); `customer_cache` (scope, query_key, payload, fetched_at, server_version). Never store session/token secret in SQLite. Clear/switch partition safely on logout; preserve unsynced legitimate staff records until reconciled.
