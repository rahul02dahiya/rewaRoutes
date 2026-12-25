# Rewa Routes developer guide

[Overview](README.md) · [Technical reference](TECHNICAL_DOCS.md) · [Environment template](.env.example)

## Set up a checkout

Use Node.js 24 with npm and Git. The test suite uses Node's built-in SQLite module. The project includes Expo SDK 54, React Native 0.81, React 19, TypeScript, the Expo development client and EAS CLI. Use the committed lockfile.

```sh
npm ci
npm test
npx tsc --noEmit
npm run lint
```

For a browser preview, run `npm run web`. Use test data. Browser records persist in local storage for the current origin. Changing the port or browser profile can show a different register. Browser tests exercise the UI, CSV handling and printable HTML. Validate SQLite, native PDF sharing, contact permissions, Google sign-in and background work on Android.

## Environment and configuration

**No application environment variables are required.** The [example file](.env.example) contains comments only. There is no copy or rename step. Adding an unused variable to an EAS environment will have no effect on the app.

| Setting | Where to change it |
| --- | --- |
| App identity, Android package, plugins and EAS project link | `app.json` under `expo`. Preserve the existing project link unless intentionally relinking. |
| Cloud build profiles | `eas.json`. The development profile includes the development client. Preview uses internal distribution. Production uses EAS defaults. |
| Android signing certificate | EAS credentials for the app, or the Play app signing certificate for a Play-distributed installation |
| Google Drive API, OAuth audience and Android client registrations | Google Cloud project used for the app |
| Language, business name and phone | In-app Settings. The register stores them and includes them in backups. |

The app reads no MongoDB URL, web client ID, service account key or Google client secret. The current Android implementation does not use Firebase or `google-services.json`. Do not commit real environment files. Expo bundles [public environment variables](https://docs.expo.dev/guides/environment-variables/) into client code. Keep credentials and access tokens out of them. If a future change reads a variable, document a safe example and the code that consumes it.

## Android development with EAS Cloud

Run these commands from the working tree that contains the updated native dependencies. Use an Expo account that has access to the project linked in `app.json`.

```sh
npx eas whoami
npx eas project:info
```

If signed out, use `npx eas login` before checking the project. Verify the project identity before submitting a build. When you need a new client, use the cloud development profile.

```sh
npx eas build --platform android --profile development
```

Install the resulting development APK on the phone. Start Metro from the same checkout and open the project in the installed client.

```sh
npx expo start --dev-client
```

This workflow needs no local Android build. Use a fresh client after adding native modules or changing native configuration. An older client can be missing Google Sign-In, background tasks, PDF printing, sharing or SVG support. JavaScript-only edits normally use the installed client. See [Expo development builds](https://docs.expo.dev/develop/development-builds/use-development-builds/).

## Enable Google Drive on Android

You can build the client before registering OAuth. The registration must match the installed app before Drive can work. Other features work offline.

1. In [Google Cloud Console](https://console.cloud.google.com/), select the project that will own the backups. Enable the **Google Drive API**. Keep using the same project and app identity across releases.
2. Configure Google Auth Platform branding, audience and data access. The app requests `https://www.googleapis.com/auth/drive.appdata` for [private app data](https://developers.google.com/workspace/drive/api/guides/appdata).
3. Run `npx eas credentials -p android` and inspect the signing certificate for the build. Record the **SHA-1** fingerprint. You do not need to download the keystore or put its password in this repo.
4. Create an OAuth client of type **Android** using `com.anonymous.rewaRoutes` with that SHA-1. Check `expo.android.package` in `app.json` for the exact spelling. Register each distinct signing certificate used for distribution, including Play app signing when applicable. See the [Google Sign-In setup guide](https://react-native-google-signin.github.io/docs/setting-up/get-config-file).
5. For an external app in Testing, add the intended Google accounts as test users. Drive consent in this mode expires after seven days. For ongoing external access, review [Google's publishing options](https://support.google.com/cloud/answer/15549945) and any verification requirements.
6. Open **Settings → Connect Google Drive**. Confirm the account before granting access. With existing phone data and an empty Drive folder, connecting can start an upload immediately. Verify the backup time and use **Find backups** to confirm a version exists.

**Account boundary:** Google sign-in authorizes backup access. It does not lock the app or create separate local registers. Disconnecting keeps the data on the phone and leaves existing cloud copies in place. Never switch to an unrelated account on a phone containing customer records.

## Import or export customers

Open **Settings → Customer list** for **Import customers**, **Export customers** and **Download sample CSV**. These actions appear only in Settings. The file is UTF-8, comma separated, with the six columns below in this order. The numbers below are examples.

```csv
Name,Mobile,Address,Campers per delivery,Price per camper,Campers with customer
Example Customer,9000000000,"Ward 3, Rewa",2,40.50,1
```

- Choose a `.csv` file up to 2,000,000 bytes. Keep mobile numbers as text with exactly ten digits. Omit the country prefix. Name is required. Address may be blank.
- Delivery quantity is a positive integer up to 99,999. Enter prices in rupees with up to two decimal places. Current camper count is a nonnegative integer up to 99,999. A blank count means zero.
- Review skipped rows and duplicates before confirming. Duplicate phone numbers, including those of archived customers, are skipped. Existing rows are never updated. New customers start on a daily schedule today. Set individual schedules afterward.
- Export includes active customers and their current camper counts. Import uses those counts as opening inventory without creating charges. CSV excludes earlier bills, payments, schedules and archived customers. Protect exported files as private customer data.

## Verify a release

Use disposable test records and a dedicated test account. The automated tests use SQLite in memory and simulated Drive responses. They do not authenticate with Google.

| Check | Expected outcome |
| --- | --- |
| First start and restart | No sample customers. Add one, switch to Hindi, close and reopen. Both the customer and language remain. |
| Small-screen controls | Scroll Today and Customers after the first save. The person-plus button stays in the header. Open the form, focus the last field and check that Save customer remains reachable above the keyboard. |
| Delivery and undo | Create a customer with two campers at ₹40. Deliver, undo and repeat. One delivery remains for that day and ₹80 is due. |
| Inventory and money | Receive ₹50 and collect one empty on a later day. ₹30 remains due. One camper remains with the customer. A return that makes a day-end count negative is rejected. |
| Historical bill | Change the current rate, then make a bill for the earlier period. The original price remains. Check Hindi text, multiple pages and Android sharing. |
| CSV | Export and import the same file alongside a new customer and an invalid row. Confirm only the new customer is added. |
| Backup and recovery | Save while offline, reconnect, check the verified time, then restore on a spare installation using the same account. Compare counts, payments, rates, balances and settings. Keep the original installation intact. |

## Troubleshooting

- **Native module missing** — Check the installed EAS client includes the current dependencies. Clearing Metro's cache cannot add missing native code.
- **Google sign-in failed** — Check the installed package and actual certificate SHA-1, Google Play services, Drive API, granted scope and test-user access.
- **Backup pending** — Check connectivity and **Back up now**. For expired consent, reconnect the same account. Free Drive space if full. Android schedules background work opportunistically.
- **Unexpected backup or empty history** — Check the signed-in account and app identity. Inspect available versions before choosing which records to keep. The new database does not import the old demo file.

Keep changes focused. Use PascalCase for components, camelCase for functions and conventional commit messages. Add regression tests for changes to money, dates, inventory, import or restore. Run the checks above before sharing changes.
