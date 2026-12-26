# Development roadmap and acceptance gates

Every phase in feature branch, small reviewable commits, synthetic test fixtures, migration dry runs before any real data. No build/deployment from this planning task. Order is deliberate: domain and security before UI.

| Phase | Tasks | Exit criteria |
| --- | --- | --- |
| 0 Baseline | Inspect existing register/storage, billing tests, backup and current Android signing; tag baseline; review plan/open decisions | App behavior and data invariants documented; no production modifications |
| 1 Backend foundation | backend Hono + D1 dev binding, shared schemas, non-secret config, error middleware, typed repositories, local Wrangler tests; dashboard static skeleton | health route, isolated migrations, foreign keys/index tests, no public secrets |
| 2 Identity and tenancy | staff CLI, public customer registration/business search, login/session refresh/revoke, manager approval, role enforcement | tenant isolation matrix, phone clash & wrong role tests, secure password KDF benchmark within actual plan constraints |
| 3 Customers and schedules | profile, rate snapshots, recurrence generator, skips/exceptions, order lifecycle/idempotency | daily/alternate/weekly/custom and leap/day-boundary tests, emergency approval, cancellations |
| 4 Ledger transactions | assignment/self-deliver/returns/payment/void corrections, D1 atomic guarded transitions, sync and outbox rows, dynamic reports | duplicate requests, racing deliver/cancel, negative stock, corrected historical rates and payment mode tests |
| 5 Android roles | auth gate, owner/manager current interface adaptation, staff assigned screen, customer register/home/orders/history, search and rate read | all scopes and workflow, cache/role expiry, no customer mutation offline |
| 6 Staff offline sync | local scoped replica and outbox, push/pull cursor, conflict UI, retries/dedupe and authorization revocation | airplane-mode and two-device tests with no duplicate balance or leaked data |
| 7 Dashboard | Shadcn Admin shell, own-business views, global read-only admin select, customers/orders/payment and report pages | server authorization, pagination, totals agree with app; no mock privileged auth remains |
| 8 Notifications | FCM config and secure send, device token lifecycle, durable outbox, monthly previous-month notice | notification retries/dedupe, logout/account switch, multi-device, Android foreground/background/cold start |
| 9 Migration/pilot | private export and staging dry run, manual profile migration and settled legacy fresh registration, roll out by role | verified backup, reconciliation, rollback plan, user approval before production deployment |

## Minimum test matrix

- Unit: dates and Asia/Kolkata month boundaries (leap Feb, 30/31, Dec/Jan), recurrence/custom weekdays, entry validation, paise/rate snapshot, held/credit, legacy paid, cancellation predicates, role scoping.
- D1 integration: concurrent transactions against same order, version CAS, duplicate idempotency key/different body, rollback of ledger/outbox when guarded status changes fail, same tenant FK, staff assignment and unassignment, auth rate limiting and revocation, retry queue. Use local and isolated remote staging.
- E2E: customer register and supplier search, manager approves/sets rate, auto-confirm recurring, extra request/accept/cancel, owner self-deliver, staff assigned delivery+return offline and sync, cash or UPI manual payment, customer dynamic bill, month notice, dashboard totals, role switch and logout.
- Regression: v1 data import/Drive backup preservation, original bill history/paid dates/calendar/preview/share, current manager workflow. Real user data never in repo or fixtures.
- Performance at target 15,000 transactions/month with burst test, indexed queries, cursor pagination, auth CPU benchmark, notification quota/backlog, low-connectivity. Build only when asked; native push will require new APK with original signing.

## Release gates

No business logic implementation before required open decisions are clear. No public account enablement until role/tenant isolation tests and secure KDF feasibility confirmed. No real-data migration until full backup verified and pilot reconciliation accepted. No automatic paid plan upgrade or builds without user direction.
