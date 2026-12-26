# Orders, delivery state and transactional integrity

## State machines (proposed implementation of confirmed rules)

```text
recurring schedule -> CONFIRMED -> ASSIGNED -> DELIVERED
                              +---------> DELIVERED (owner/manager self-delivery)
emergency request -> PENDING -> CONFIRMED -> ASSIGNED -> DELIVERED
                              -> REJECTED
PENDING / CONFIRMED / ASSIGNED -> CANCELLED (customer before delivery)
```

Customer selects today/tomorrow/custom date; non-scheduled/extra request is emergency with manager acceptance. Recurring schedule generated automatically with no approval. No separate emergency rate. Owner/manager can update status, reject pending requests, assign/reassign delivery user or perform delivery directly; delivery staff only confirms assigned orders. Delivered, rejected and cancelled are terminal for ordinary transitions. If a delivery is wrong, use explicit manager correction with audit, not ordinary customer cancellation. Cancel a single scheduled occurrence without altering future cadence; mark exception/cancel order to prevent regeneration. Customer can skip or edit a future scheduled date; validate cutoff and any already-delivered date. User did not define a special dispatch cutoff, so don't impose one in MVP; cancellation allowed up to delivery confirmation.

## Recurring generation

- Compute Asia/Kolkata business date and use existing recurrence semantics (daily, every other day relative to start, weekly relative to start, selected weekdays).
- Proposed daily or rolling-horizon batch generation, upsert using unique schedule/day key. Each new occurrence is confirmed. Respect end date, inactive customer/business, skip/quantity override. Re-run safe; never reset explicit cancellation/delivery. Need a rolling future list without writes? compute preview then materialize bounded window. Catch up missed generations; no charging simply because schedule created order.
- A customer can submit separate extra order on a regular day, subject to manager approval. Preserve original regular cadence. Existing v1 restricts one delivery per customer per day: decide v2 per-order entries vs grouped daily read model (recommended individual fulfilled orders and aggregate for legacy UI), explicitly test multiple deliveries plus partial returns.
- Manager assignment transaction validates staff membership active, same business, permitted role; unassigned owner/manager direct delivery allowed. Reassignment/version invalidates outdated staff actions.

## Command processing contract

Every mutation includes authenticated actor + server-derived scope, client-generated operation UUID / `Idempotency-Key`, entity version if updating, validated data. Server returns committed version and canonical entity. Repeated same key + identical normalized request returns same result; same key with different request fails with 409. Unique operation marker/receipt persisted atomically with all effects; don't treat a queue as the transaction. For independent orders on the same day, distinct operation IDs mean distinct requests.

Use D1 prepared statements and a documented atomic `batch()` design. A read before a batch does not provide a lock. State transitions must use guarded SQL predicates and constraints/triggers or an equivalent primitive so a failed conditional transition rolls back all dependent writes (including entry, sync event and outbox). Prove this in integration tests with two concurrent requests. Do not set status in one HTTP request and create ledger entry in another. Avoid unsupported interactive SQL transaction patterns.

| Command | Atomic unit | Checks | Effects |
| --- | --- | --- | --- |
| Register customer | User+membership+customer | normalized unique phone, active tenant, input validated | set default 4000 paise, pending if approval gate, emit relevant change |
| Create emergency | order+operation record+outbox | approved self, positive qty/date, active business | pending order, owner/manager alert |
| Generate recurring | order+idempotency anchor | active schedule, correct day, no skip | confirmed unique schedule/day |
| Cancel | guarded order update + optional exception + change/outbox | own, current version, status not delivered/rejected/cancelled | cancel, no ledger debit; notify assigned actor |
| Confirm/reject/assign | guarded update+change/outbox | owner/manager membership, valid same-tenant staff | state transition, notifications |
| Complete delivery | order/ledger/change/outbox | allowed actor, valid status/version, actual qty/returns, no negative stock | set delivered, insert unique fulfillment entry with actual current rate; notify customer |
| Record return | return entry+change | assigned/current permitted scope, quantity <= held | adjust held derived count |
| Record payment | payment entry+change | owner/manager verified cash/UPI, amount >0 | retain actual payment date/mode; balance derives |
| Correct/archive | guarded void/replacement or archive + audit | owner/manager, preserve ledger invariants | never silently delete history; recalc dynamic bills |

## Accounting

Ledger records actual deliveries (qty, unit rate in paise, returned qty), returns and confirmed payments. Order status never creates amount due until delivery. Each delivery snapshots current server-side customer price; client displayed price informational, show confirmation if rate changed. Old delivered rate unchanged. Customer cannot write payment or set amount due. Record payment dates actually provided, not fabricated. Historical old paid flag reduces amount due but does not imply a date. Camper held = opening stock + sum delivered - sum returned. Monthly charges = sum actual delivered quantity × snapshot rate in period. Opening balance from earlier ledger; amount due = opening + charges - payments - prior paid markers per existing calculation. Audit correction and repeat validation of stock across chronologically affected records. Negative due can represent credit per existing model; display appropriately, not fabricate a collection.

## Concurrency and failure scenarios

- Delivery vs cancellation: if delivery committed first, cancel returns 409 and latest delivered; if cancellation first, delivery confirmation is rejected (no charge). Offline physical-delivery dispute surfaced to manager; never silently overwrite.
- Two devices both confirm: only one active order-linked entry; replay returns same result, conflict otherwise.
- Payment retries: dedupe exact op ID, never duplicate money entry; legitimate distinct payments allowed.
- Multi-device updates: compare-and-set version, report current state on 409; do not last-write-wins financial edits.
- DB commit succeeds but notification enqueue fails: durable outbox retry. Notification failure never rolls back business ledger. Cursor event and mutation persist together.
- Protect customer identity and assignments in all queries and indexes, including reporting and sync.
