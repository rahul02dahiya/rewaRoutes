# System architecture

## Chosen stack

| Layer | Choice | Responsibilities |
| --- | --- | --- |
| Android | Existing Expo SDK 54 / React Native / TypeScript (upgrade separately if needed) | Role navigation, manager register, customer UI, native SQLite, Expo Notifications |
| Web | Shadcn Admin (React, Vite, Tailwind, TypeScript) | Browser operations/reporting and global admin view |
| API | TypeScript + Hono on Cloudflare Workers | REST, validation, authorization, domain commands, reporting |
| Cloud DB | Cloudflare D1 (SQLite-compatible) | Canonical tenant-scoped relational data, ordered changes |
| Local DB | expo-sqlite | Offline manager/staff replica and outbox; minimal customer cache |
| Background work | Cloudflare Cron Triggers + Queues, only as necessary | Recurring orders, first-of-month bill notices, bounded jobs/retries |
| Push | FCM HTTP v1 + Expo Notifications native device token | Android delivery, no SMS; see notification plan |
| Validation/shared types | Zod | Shared schemas, error contracts, typed API client |
| Secrets | Worker secrets, secure local CLI credentials, Expo SecureStore | Never place service account private keys in repo/app |

No own VM, Docker server or VPS required; Workers hosts execution. Vite builds static dashboard assets, deploy to Cloudflare Pages or Workers static assets with API under same origin where practical. Prefer stable REST routes and ordinary request/response; no realtime sockets initially. Refresh after notifications rather than aggressive polling. No Meta messaging or Firebase data database.

## Proposed incremental repo layout

Do not reorganize the shipped app until its release branch is safe. New package folders may be introduced in a feature branch; keep existing app paths working while moving shared logic.

```text
rewaRoutes/
  app/                    existing Expo Router and new role navigation
  src/register/            current register/model, bills, storage; adapt behind repo interface
  src/customer/            customer UI and cache
  src/delivery/            assigned deliveries
  src/auth/                secure token + identity routing
  src/sync/                SQLite outbox, read replica
  backend/
    src/index.ts           Hono app, middleware, routes
    src/config.ts          non-secret defaults
    src/modules/
      auth/ businesses/ customers/ schedules/ orders/
      entries/ payments/ reporting/ notifications/ sync/
    migrations/            versioned D1 migrations
    scripts/admin-cli.ts   authorized account provisioning/reset
    wrangler.toml          binding names, cron, environments
    tests/                 integration/domain tests
  dashboard/               Vite React app, Shadcn UI, routes/API client
  packages/contracts/      DTOs/Zod schemas only, no runtime secrets
  plan/                    these design documents
```

Use separate DB bindings and secrets for dev, staging and production. Restrict CORS; HTTPS. Hono middleware resolves identity, business membership and permissions, then route validates command, invokes service and returns typed response. Services enforce authoritative rules; repositories build parameterized SQL. Database is authoritative, not local Redux state; mobile caches are views/replicas. Server assigns timestamps and tenant scope, not caller. Never expose D1 credentials to mobile or web.

## Data and job flow

```text
Android / Dashboard --> HTTPS Hono API --> scoped domain service --> D1
                         |                                  |
                         |                           sync change/outbox
                         |                                  |
Manager/staff SQLite <-- pull cursor / push idempotency ----+
Customer cache <------- read-only scoped queries
Cron --> batch job --> D1 durable notification outbox --> Queue/worker --> FCM
                                                          --> Android
```

A queue is a transport, not the source of truth. Domain commits persist work before dispatch. Cron scans outstanding jobs in bounded pages, reconciles failed enqueue, and respects free-tier quotas. No unsupported assumption that background tasks always run on Android.

## Official references

- Hono: https://hono.dev/docs/getting-started/cloudflare-workers
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- D1: https://developers.cloudflare.com/d1/
- Queues: https://developers.cloudflare.com/queues/platform/pricing/
- Expo native FCM: https://docs.expo.dev/push-notifications/sending-notifications-custom/
- Dashboard starter: https://github.com/satnaing/shadcn-admin (review upstream license, dependencies and demo components when adopting; no cloned code in this planning commit).
