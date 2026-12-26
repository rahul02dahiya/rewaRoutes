# Operations, configuration, free-tier constraints and security

## Config vs secrets

Non-secret defaults in backend config.ts (shared UI uses backend response): DEFAULT_CAMPER_RATE_PAISE=4000, business timezone Asia/Kolkata, allowed order frequency, page size/queue batch defaults, supported payment modes cash/upi. Do not treat default rate as live authoritative after registration; per-customer D1 rate is returned from API. Business UPI ID and public directory fields are business data, not secrets. Environment vars/bindings only deployment-specific values (DB, queue, allowed origins, environment names), Worker secrets for signing/FCM service credentials and trusted CLI credentials. Never commit service account JSON/private keys, user data, production token, secrets or exported DB. Expo app config contains only public config; production upgrade must preserve existing Android package/signing. Web VITE_ and EXPO_PUBLIC_ variables are public.

## Capacity and cost (verified docs, estimates not guaranteed)

Starting target: ~15,000 transactions/month (~500/day average). A transaction is not a single request: logins, directory, orders, status, refresh, reads, retries and notifications generate additional traffic. If 500 business actions/day consume ~10 API calls each, that is ~5,000/day plus active-device traffic. For 15k customers or many daily messages, usage differs; measure actual peak month-start batching and polling. Avoid unconditional background polling every minute: 15,000 devices x 60 requests/hour already exceeds free request cap.

| Service | Starting free constraints |
| --- | --- |
| Workers | 100k HTTP requests/day across Free account; 10 ms CPU/request for typical Free Worker, cron free CPU constrained; secure auth KDF is specific launch gate |
| D1 | 5m rows read/day, 100k rows written/day, up to 500 MB per Free DB and 5 GB total account storage (verify latest limits before deploy) |
| Queues | 10k operations/day Free; normally 3 operations/message, retries add reads, 24-hour retention (durable DB outbox for recovery) |
| FCM | Messaging delivery no fee; API quotas, transient errors and device permission still apply |
| Dashboard static hosting | Cloudflare Pages/static assets, expected free for initial traffic; monitor plan limits |

Quota dates/limits can change; check before production, no guarantee of perpetual free use and no automatic paid upgrades. Use indexed filters, pagination, bounded sync/recurrence/monthly batches, aggregate SQL, ETag/cache and targeted refresh. Month-start potentially large notification bursts: chunk by recipient, resume via cursor and outbox delivery across daily budget safely; if 15k active customers all need notice on 1st, 10k free queue operations may not suffice for one-day delivery. Avoid queue-per-device if over quota; bounded D1 outbox scanning or agreed budget/timing tradeoff. Monitor usage before promising all on-day. No WhatsApp/Meta messaging charges because excluded. No payment gateway, SMS or OTP charges because excluded.

Sources: https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/d1/platform/limits/ ; https://developers.cloudflare.com/queues/platform/pricing/ ; https://firebase.google.com/products/cloud-messaging

## Operational checklist

- Three environments with separate D1 bindings, FCM projects/credentials where appropriate, test users and staff CLI profiles. Local Wrangler dev migrations first; remote staging before production. Explicitly identify account/database and migration version; no accidental live commands.
- HTTPS only, restrict CORS to dashboard origin, secure cookies/CSRF web, no sensitive payloads in logs, redact error details. Parameterized SQL, schema validate and constrain quantities/dates, RBAC/tenant-scoped repositories, rate-limit login/register and bulk query paths. Audit actor/version/reason for financial corrections and staff access changes.
- Deploy backend API and dashboard independently after authorization; manual Android EAS preview build when requested, using existing account and signing. No automated build/publish/paid tier added by this plan. GitHub repo link + preview profile should be verified in Expo Dashboard; no env needed for old app until adding Firebase/other native config separately.
- Use D1 scoped backups/export/recovery practice and encrypted/private storage; periodically verify restore on disposable database and reconcile. Keep local manager outbox durable, customer cache minimal; revoke lost device/session, deactivate token. Restrict FCM credential to sending, separate client config. Store only minimum personal data; no PII in public logs or project docs. Account disable and archive behavior should preserve financial audit.
- Observe metrics: request rate, status/latency, auth failure limits, D1 row reads/writes, storage, queue pending/backlog, notification delivery errors/dead tokens, last successful recurrence/monthly scan, sync conflicts/age. Correlation request IDs, no plaintext phone/password/tokens in logs. Have explicit alert thresholds near daily limits and safe degrade (write failure visibly reported, no silent success). 
- Validate reporting sums and date periods; backup sanity check before any schema migration; version API contracts and DB migrations with rollback plan. No actual live credentials or user data committed.

## Security gates

Confirm secure password verification can run within platform CPU constraints (see auth doc); never use plaintext, weak unsalted hashing or hardcoded passwords. Validate current session and business membership on every protected operation, particularly sync and token registration. Revoke privileges immediately on server, rotate keys and sessions after compromise. Check for SQL injection, IDOR across all roles, CSRF, sign-up abuse, token rotation/logout, app cache isolation, notification target correctness. Use least-privilege administrative CLI with audit. Defer production until all tests pass.
