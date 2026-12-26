# RewaRoutes — Plan Beta

26 December 2026. This is the near-term implementation plan for one existing water delivery business with one owner who also manages and delivers, one occasional driver, and roughly 40–200 customers. It is deliberately smaller than [future plan](../plan/README.md), which is kept unchanged and deferred.

One Android APK, three roles (Owner, Driver, Customer); one Hono/TypeScript Worker and one D1 database. Owner and driver offline-first using SQLite; customer online-first with cached history/bills. No separate mobile apps, web dashboard, multi-business directory, role hierarchy, payments gateway, Meta messaging, maps/location picker or iOS in Beta. No migration, code changes, build or deployment in this documentation commit.

## Documents

- [01-scope-and-decisions.md](01-scope-and-decisions.md) — confirmed decisions, user requirements and deferred scope.
- [02-architecture-and-database.md](02-architecture-and-database.md) — minimal modules, schema, auth, API boundaries.
- [03-orders-and-transactions.md](03-orders-and-transactions.md) — recurring, emergency, approval, assignment, ledger and billing.
- [04-app-ui-and-sync.md](04-app-ui-and-sync.md) — role screens, pending registrations, plain language, offline queue and manual fallback.
- [05-implementation-and-release.md](05-implementation-and-release.md) — engineering tasks, deployment gates and tests.

The Beta documents supersede future-plan requirements only for this release. Technical identifiers in this draft are provisional; agree nomenclature with owner before implementation. No change to existing app names.
