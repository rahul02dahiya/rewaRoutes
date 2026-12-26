# RewaRoutes v2 — implementation plan

Planning baseline: 26 December 2026. These are design documents, not implemented functionality. Current production/preview code, SQLite register, Google Drive backup, and billing remain unchanged by this documentation commit. Start implementation on a separate feature branch after reviewing this plan.

## Goal

One Android Expo application with role-specific experiences, plus a browser administration dashboard, backed by a low-cost multi-tenant service. Keep the current small water-delivery business usable while adding self-registration, orders, scheduling, delivery assignments and cloud data. Target approximately 15,000 monthly transactions initially, with a zero hosting budget as a design target rather than a guarantee.

## Read in order

| File | Purpose |
| --- | --- |
| [01-requirements.md](01-requirements.md) | Product scope, roles, business rules and acceptance criteria |
| [02-architecture.md](02-architecture.md) | Deployable components, monorepo layout, modules and cloud dependencies |
| [03-database.md](03-database.md) | Proposed relational schema, constraints, indexes and data ownership |
| [04-auth-and-permissions.md](04-auth-and-permissions.md) | Registration, session handling, role/tenant access, CLI staff provisioning |
| [05-orders-and-transactions.md](05-orders-and-transactions.md) | Order state machines, recurring schedules, transactional invariants and accounting |
| [06-api-contracts.md](06-api-contracts.md) | REST route map, request/response conventions, authorization and examples |
| [07-mobile-and-dashboard.md](07-mobile-and-dashboard.md) | Role-based screens, navigation and Shadcn Admin dashboard |
| [08-offline-sync.md](08-offline-sync.md) | Manager/staff offline outbox, conflict handling and customer cache |
| [09-billing-and-notifications.md](09-billing-and-notifications.md) | Monthly dynamic bills, FCM, job processing and notification retention |
| [10-migration-and-rollout.md](10-migration-and-rollout.md) | Manual migration, preserving old records and staged release |
| [11-implementation-roadmap.md](11-implementation-roadmap.md) | Ordered engineering tasks, test cases and release gates |
| [12-stakeholder-decisions.md](12-stakeholder-decisions.md) | Conversation Q&A, agreed decisions vs open implementation choices |
| [13-operations-and-security.md](13-operations-and-security.md) | Configuration, quota estimates, deployment, operational security |

## Non-goals

No WhatsApp, Instagram, Facebook or Messenger integration (separate project). No payment gateway, payment auto-verification, SMS or OTP, iOS development, stored bill/PDF table, or public staff registration. No automatic legacy history linking. No code changes or deployments as part of this planning commit.

**Status notation:** Confirmed = user agreed. Proposed = engineering design to review or implement; it is not a decision made on the user's behalf. Open = explicitly needs a decision before the dependent feature ships.
