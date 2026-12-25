# Rewa Routes

An offline water camper delivery register for one operator using one Android phone. Record deliveries and empty returns independently, collect payments, and share customer bills in English or Hindi.

[Developer guide](DEVELOPER_GUIDE.md) · [Technical reference](TECHNICAL_DOCS.md) · [Environment template](.env.example)

## Daily use

Use **Add customer** in the top bar of Today or Customers. On narrow screens the same button shows a person-plus icon and **Add**. Scroll through the form as needed. **Save customer** stays at the bottom. Tap an underlined customer name to open their history.

| Screen | What to do |
| --- | --- |
| **Today** | See scheduled stops, tap **Delivered** for the usual quantity, or change the quantities. Tap **Return** to collect empties separately. Tap the camper count to see who holds them. |
| **Customers** | Add or edit a customer, set delivery days and price per camper, and open their history. Archived customers keep their records. |
| **Bills** | Filter by due, paid or credit. Choose a period, tap **Got paid** to enter an amount, or **Make bill** to preview and share a PDF. |
| **Settings** | Choose English or हिन्दी, set the business details printed on bills, import or export customers, and connect Google Drive. |

For example, delivering two campers at ₹40 each adds ₹80. Collecting ₹50 leaves ₹30 due. If one empty comes back later, the customer still owes ₹30 and has one camper, assuming they started with none.

## Where the records live

- The Android register starts empty in `rewa-register-v1.db`. The old `rewaRoutes.db` is left untouched. No legacy records or demo customers are imported.
- Google Drive backup is optional. On a replacement phone, connect the same Google account and use **Find backups** before entering new records. Restore replaces the local register.
- A customer CSV contains active customers and current camper counts. Only a full backup includes delivery and payment history.
- The register belongs to the phone. Switching Google accounts leaves the same local data in place and can copy it to the new account. Use one operator and one trusted backup account per installation.

## Run from source

Use Node.js 24 and npm. The project requires no `.env` file. For a quick browser preview with separate browser storage, run these commands from the repository root.

```sh
npm ci
npm run web
```

Use an [EAS Cloud development build](DEVELOPER_GUIDE.md#android-development-with-eas-cloud) for Android testing. An older development client may lack the native modules used by this version. The browser preview cannot validate Google Drive, Android SQLite or native sharing.

## Checks

```sh
npm test
npx tsc --noEmit
npm run lint
```

See the [developer guide](DEVELOPER_GUIDE.md) for Google sign-in setup, CSV examples and device checks. The [technical reference](TECHNICAL_DOCS.md) covers storage, billing and backup behavior.
