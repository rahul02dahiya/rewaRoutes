# Offline sync and caching

## Confirmed direction

Manager and delivery staff work offline where necessary. Customer always needs internet for login, order/cancel/schedule updates; read-only history/bills may be cached to save reads and time. Dashboard online-only. Cloud D1 becomes authoritative once v2 rollout complete; Google Drive v1 backups remain private recovery/migration source, not a competing cloud-sync mechanism.

## Staff replica and outbox

1. On authenticated online login, download role-scoped bootstrap with stable high-water cursor (paginate at consistent cutoff or apply follow-up deltas) plus permitted customers/assignments and ledger data. Manager own business; staff assigned tasks and minimal needed contact/address only, no complete ledger/payments. Partition local SQLite by user + business, never display data before session scope established.
2. On permitted offline command, generate UUID op_id and retain entity expected_version, command, local timestamp and intended business date. Atomically write pending operation and optimistic UI projection in SQLite. Show distinct "Pending sync" badge; do not treat offline delivered as server-confirmed until acknowledgement. Keep queue durable across crash/restart.
3. When online/auth valid, pull latest scope changes, send bounded batches of typed commands in dependency order; per-op success/retry/conflict with server version. Use same idempotency key on retry; no duplicate charge. On transient network use exponential backoff with jitter. Do not retry 409/403/422 infinitely. Pull response changes through last acknowledged cursor; commit local entity updates and cursor atomically.
4. Pull changed rows by monotonic server cursor; validate current memberships and assignment. Include tombstones/unassignment revocation and updated scope manifest. Never return raw full-tenant deltas to staff; redaction before send and remove revoked local access. For cursor beyond retention, fresh role-scoped bootstrap; preserve pending outbox separately.
5. On conflict, keep original pending payload and server value for manager resolution. Never last-write-wins financial/delivery records. If staff recorded physical delivery offline but customer cancelled online first, reject stale state/charge, show dispute to manager for explicit correction and audit. If network success response lost, retry same op. If role revoked or user logged out remotely, stop uploads, lock stale local view, do not allow stale elevated edits. Device loss/reinstall cannot guarantee unsynced records survive: clear status message.

## Customer cache

Cache read-only responses by scope and query (month/range/profile). Persist only necessary own data; show last synced timestamp, offline banner, stale data warning. No local mutating queue for customers. Refetch on app open, pull-to-refresh, successful mutation and relevant FCM deep link. Use ETag/version/cursor as practical, stale time + targeted invalidation, avoid continuous per-device polling. Clear cache on sign-out/account switch, isolate per account, never show previous user's data. Store secrets in SecureStore. Customer may read existing cached bill if offline, no attempt to cancel or order until online.

## Conflict table

| Case | Handling |
| --- | --- |
| Cancel vs deliver | Server guarded transition wins; manager resolves if physical delivery disputed |
| Same entry modified twice | Version mismatch 409, refresh and deliberate reapply |
| Duplicate network operation | Original result via operation ID |
| Staff reassigned while offline | Server rejects stale assignment and removes data access |
| Rates changed while offline | Confirm authoritative server rate at actual recording; flag deviation from displayed stale rate for manager review |
| Payment offline | Manager only, op id + actual date, validation on sync; no customer auto-credit |
| Missing cursor/long offline | Role bootstrap + retain/revalidate pending operations |
| Auth expired | Pause network sync, reauth, preserve unsent work privately |

## Migration/backup safety

Do not erase v1 DB on first v2 login. Capture and verify a private full backup before migration; old customer CSV is not complete financial backup. Separate staged storage versions and rollback gate; do not restore an old snapshot over new cloud transactions automatically. Explicitly test airplane mode, process kill, restart, expired login, account switch, cross-tenant data leakage, replay, partial failure, and simultaneous devices.
