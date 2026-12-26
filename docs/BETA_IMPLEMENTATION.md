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

## Bill-ready notification and amount
On the first day of each IST calendar month, the scheduler enqueues one
previous-month bill-ready event per approved customer. Its Android notification
says the bill is ready and contains the non-sensitive period (YYYY-MM), not an
amount or customer ID. Tapping opens the authenticated customer's Bills screen
for that exact calendar month, even if they tap after a later month starts;
the total delivery charges are displayed prominently as **Total bill for this
month**, plus payments in the period, period balance/credit and separate current
all-date amount due. All numbers are computed from actual non-voided ledger
entries in one database read snapshot. The cache is never the authoritative bill
and its timestamp is shown. There is no stored/generated bill table.

**Stakeholder decision before live FCM:** The original requirement asks that the
notification inform the customer of the total. This preview supplies it directly
in the authenticated notification-opened bill view, not on the Android
lock screen. Showing a financial amount directly in the push text is an explicit
privacy/product choice for the owner/customer pilot; it has not been enabled or
silently claimed complete. If approved later, calculate the amount from the
live ledger at send time rather than persisting bill records.

## Free CI runtime smoke
The new branch-only GitHub Actions workflow runs on the standard free public
Ubuntu runner (skips a private repository). It only checks out source with
read-only permissions, installs locked backend dependencies, tests the API and
starts Wrangler/Workerd on loopback using a fresh synthetic D1 database in a
temporary directory. No real credentials, Firebase sends, deployed Worker/D1,
release, artifact upload or hosted APK build. Run the same locally with
`cd backend && npm ci && npm run test:http`. This verifies the real local HTTP
runtime, not a production Worker CPU/quota benchmark.
