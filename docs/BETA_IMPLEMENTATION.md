# Beta implementation preview (developer only)
The Plan Beta branch is intentionally separate from v1. Default Expo behavior
is unchanged when `EXPO_PUBLIC_BETA_API_URL` is unset; the Beta app uses its own
SQLite database and SecureStore keys. Do not import real v1 data or connect the
production Google Drive backup to Beta.

1. Follow [backend/README.md](../backend/README.md) to run D1 and the API locally,
   with a generated local secret and fictional owner/driver credentials.
2. Set `EXPO_PUBLIC_BETA_API_URL` in a private .env file to the development API. For
   an Android emulator the usual host address is http://10.0.2.2:8787;
   for a physical test device use a reachable private development address. HTTP
   is accepted only in development; release API must use HTTPS.
3. SecureStore is a new native module; a separately authorized development
   build is required to test on real Android. No release build is triggered.
4. Sign in as a synthetic owner; request a synthetic customer account; approve
   it; schedule deliveries; create extra order; approve and assign to driver.
   Driver sees assigned work only. Owner records payment/return and negotiated
   rates. Customer views personal profile, orders/schedules and monthly history.
5. Offline owner/driver changes are durable commands in a separate SQLite
   outbox, optimistic status is labeled not synced, and reconnect/foreground
   plus manual Sync now use one serialized routine. Review conflicts in
   Settings; do not silently discard them. Customer writes require internet;
   date-scoped snapshots and bill history are read-only cached data.
6. Bulk assignment supports up to 200 explicit orders in one atomic command.
   All rows are revalidated by version/day/status and the target driver's role.

## Known release gates
Live FCM setup/delivery and physical Android notification tests, richer owner/customer profile editing and verified
legacy migration, full Hindi parity/nomenclature review, production auth CPU
benchmark, independent security review and physical Android testing remain.
The UI is a development preview, not a migration or replacement of the
existing installed register. No production deployment or data migration.

## Optional notifications
The app asks for notification permission only on an explicit tap, uses native
Android FCM tokens, re-registers rotated tokens, and deactivates the installation
on logout or opt-out. Add the authorized Firebase project's Android
google-services configuration and real Worker secret separately during a pilot;
none is included in this branch. The backend scheduled job is disabled without
explicit configuration. First-of-month IST creates a single previous-month
notification event per approved customer without a stored bill; it tells the
customer to open the app rather than exposing financial balances on a lock screen.
Payments and return/delivery records can be corrected by the owner with a reason;
the original record stays in the ledger for audit.
