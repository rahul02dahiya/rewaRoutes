# Rewa Routes technical reference

[Overview](README.md) · [Developer setup and verification](DEVELOPER_GUIDE.md) · [Environment template](.env.example)

## System boundary

Rewa Routes is a single-operator Android register. Local storage is authoritative. No application server, MongoDB connection or internet access is needed for deliveries, payments, customer history or bill calculation. Optional Google Drive snapshots let an operator recover the register on another phone. There is no live synchronization, record merging or multi-user access control.

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Application | [Root layout](app/_layout.tsx), [home screen](app/index.tsx) | Expo Router, Redux provider, navigation state, Today, Customers, Bills, search and undo |
| Views | [Forms](src/register/Forms.tsx), [Account](src/register/Account.tsx), [Preferences](src/register/Preferences.tsx), [UI](src/register/ui.tsx) | Customer and movement editing, history, dates, language, settings and file actions |
| Domain | [Model](src/register/model.ts) | Types, validation, scheduling, balances and inventory |
| Persistence | [Native database](src/register/db.ts), [storage](src/register/storage.ts), [Redux store](src/store/index.ts) | SQLite transactions, revisions, safety copy and UI refresh |
| Interchange | [CSV](src/register/csv.ts), [statement](src/register/statement.ts) | Customer transfer and printable account statements |
| Backup | [Coordinator](src/register/backup.ts), [Drive client](src/register/driveClient.ts), [snapshot](src/register/snapshot.ts) | Google authorization, upload and restore checks, retention and background work |

The app uses Expo SDK 54, React Native 0.81 and TypeScript. The main screen hosts a stack of view states. Today, Customers and Bills are the root views. Forms use modal sheets. The visual prototypes under `docs/mockups` run independently and contain sample data.

## Persistence and consistency

### Android

The current SQLite file is `rewa-register-v1.db`. Initialization creates the tables if missing, enables foreign keys, sets a five-second busy timeout and marks the database as schema version 1. A new register starts empty. The previous `rewaRoutes.db` and demo data are outside this path. There is no automatic legacy import.

| SQLite object | Contents and constraints |
| --- | --- |
| `customers` | Text primary key `id` and the serialized customer in `data` |
| `movements` | Text primary key `id`, `customer` referencing the customer ID, `day`, `kind` and the serialized entry in `data` |
| `one_drop` | Partial unique index on `(customer, day)` for `kind = 'delivery'`. Independent returns and payments may occur multiple times per day. |
| `meta` | Text key/value rows. `settings` holds language and business details, `revision` tracks register changes, `drive` stores device-specific backup state and `safety` holds the previous local register after restore. |

The in-memory `Book` contains `people`, `entries`, `hi`, `business` and `phone`. Redux caches a book and its revision. Screen selection, search and the short undo window live in the UI.

1. A form or action produces the proposed book. `checkBook` validates the complete set with Zod, then checks IDs, phones, relationships, delivery uniqueness and inventory.
2. `Register.save` opens `BEGIN IMMEDIATE`, compares the stored revision with the caller's expected revision and rejects stale writes.
3. It compares current and proposed records, writes differences, saves settings and increments the revision. Restore also writes the safety copy and updated Drive state in the same transaction. Any failure rolls back.
4. After commit, the app reloads Redux. Where undo is offered, the previous book is available for ten seconds. Undo saves another revision. Edits can mark entries as corrected, but the app does not maintain an immutable audit log.

Validation, comparison and reload operate on the whole register. Native writes are synchronous. Profile large datasets before increasing the expected record volume. Future schema changes need explicit migrations for existing files and compatibility handling for snapshots.

### Browser preview

[db.web.ts](src/register/db.web.ts) replaces the native adapter with browser local storage under `rewa-register-web-v1`. It validates the book and checks revisions. It does not open the Android database or connect to Drive. Clearing browser site data removes this preview register.

## Delivery and billing rules

**Dates.** The business day is calculated in India time (UTC+05:30). Stored dates are `YYYY-MM-DD`. A schedule starts on the customer's start date. Daily runs every day, Alternate every second day, Weekly every seventh day, and Custom matches selected weekdays (Sunday = 0). Archived customers retain their history, balances and inventory.

**Delivery.** The usual quantity and current price are copied into a new delivery. One-tap delivery assumes zero empty returns and zero payment. Edit the day's total for an extra drop. Changing the customer rate does not reprice earlier entries. A delivery may include returned empties. Money entered alongside a delivery becomes a separate payment in the same save.

**Inventory.** A return may happen without a delivery. It never creates a charge. The count held through a date equals opening campers plus full campers delivered minus all collected empties. Each customer's day-end count must remain nonnegative, including after backdating, corrections or deletion. An opening count adds no debt.

**Billing.** Money is stored in integer paise and displayed in rupees. The date range includes both endpoints. The app sums the actual rate on each delivery. Payments belong to the customer and can cover multiple deliveries.

```text
Opening balance = earlier delivery charges − earlier payments
Period charges  = sum of each delivery's quantity × its saved price
Closing balance = opening balance + period charges − period payments
```

A negative closing balance is credit. For example, two campers at ₹40 and a ₹50 payment leave ₹30 due. A later return changes the camper count only. An extra ₹40 payment produces ₹10 credit. Payment corrections are independent of delivery corrections.

**Statements.** History and the printed statement both use `summary`. **Make bill** renders a statement for the selected customer and dates. Generating it again creates no ledger entry. Native PDF output uses Expo Print and the system share sheet through Expo Sharing. The operator selects the recipient. Web opens printable HTML. No issued-invoice archive or automatic sending is implemented.

## Customer files

[Settings](src/register/Preferences.tsx) uses Expo Document Picker and Papa Parse for import. The importer checks the file, validates headers and rows, skips existing and repeated phone numbers, and previews accepted rows before a single save. CSV export uses UTF-8 with a byte order mark, quoted fields and formula escaping. Android uses the system folder picker. Web uses a browser download.

Only active customer details, usual quantities, prices and current holdings are exported. Imported holdings become opening counts. Schedules start daily on the import date. Use [the CSV guide](DEVELOPER_GUIDE.md#import-or-export-customers) for the exact format. CSV cannot restore financial history.

## Google Drive backup

### Authorization and ownership

The Android client loads native Google Sign-In when needed and requests [Drive app data access](https://developers.google.com/workspace/drive/api/guides/appdata). The registered package and signing SHA-1 identify the Android client. See [OAuth setup](DEVELOPER_GUIDE.md#enable-google-drive-on-android). No application environment variable supplies a Google secret.

The coordinator checks that silent sign-in returns the connected account ID and required scope before obtaining an access token. The metadata stores account ID, email, last known remote file ID, saved revision, time, error and background availability. The snapshot excludes these device fields, tokens, cached PDFs and the safety copy.

**Privacy limitation.** The backup destination is account-specific, but local records are shared by anyone with access to the installed app. Disconnecting stops future uploads and retains local records and previous Drive copies. Connecting a different Google account can upload the current phone's data to that account. Do not use account switching as operator isolation.

### When an upload runs

| Trigger | Behavior |
| --- | --- |
| Connection | Look for existing snapshots. An empty destination and populated register can trigger an immediate upload. |
| Local revision change | The foreground hook schedules an attempt after 30 seconds. Subsequent changes restart the timer. |
| Recovery | The foreground hook attempts upload when the app becomes active, shortly after network reconnection and on a five-minute interval while mounted. |
| Background | Expo Task Manager runs `rewa-drive-v1` through Expo Background Task when available. A requested 15-minute minimum interval is subject to [Android scheduling](https://docs.expo.dev/versions/v54.0.0/sdk/background-task/). |
| Manual | **Back up now** triggers an explicit attempt. Empty-register and conflicting-head protections still apply. |

A revision different from the last verified revision means local changes are pending. Uploading an older revision while another edit occurs leaves the newer change pending. A conflict, authorization failure or full storage pauses automatic attempts until resolved. Network failures can retry. Only the last verified upload is recoverable from Drive.

### File format and retention

1. List matching `rewa-register-*.json` files in `appDataFolder` by creation time, newest first. Reject an empty register. A remote head different from the expected one requires an explicit choice.
2. Serialize `{ schema: 1, revision, book }` as the payload string. The JSON envelope contains the payload and its SHA-256 checksum. This detects corruption. The app does not add its own encryption or digital signature.
3. Start a [Drive resumable upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads), send the JSON, then download the new file and compare it with the uploaded text. Record success only after it matches.
4. Attempt to keep the latest seven versions by removing older listed files after verification. Cleanup is best effort. Failed deletions can leave extra copies.

### Recovery and conflicts

Use **Settings → Find backups**. The operator selects a version by timestamp and customer count. The app downloads it, verifies integrity, checks schema and revision, and validates the complete register before asking for confirmation. Unsupported or damaged files should be left untouched. Try an earlier version when necessary.

Restore replaces the current book and stores one local recovery copy. It rejects a stale revision rather than overwriting edits made during download. The restored revision is pending for backup. **Recover previous phone records** uses the safety copy. A later restore replaces that single safety copy.

If a newer remote head is found, the owner can restore from Drive or explicitly choose **Keep this phone’s records**. No automatic merge occurs. Use one active phone at a time.

## Verification

[Register tests](tests/register.test.ts) exercise the business rules, real in-memory SQLite transactions, revision checks, rollback, CSV, statements and snapshot integrity. [Drive client tests](tests/drive.test.ts) use simulated HTTP responses. Follow the [device checklist](DEVELOPER_GUIDE.md#verify-a-release) for real Google authorization, background scheduling, PDF rendering, system sharing and replacement-phone restore.
