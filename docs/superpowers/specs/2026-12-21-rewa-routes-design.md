# Rewa Routes | Delivery register for one person

Design for review · 21 December 2026

## Decisions and goals

One person runs deliveries on one Android phone. They need to record a stop with one hand, answer a customer's question about a bill, and recover their records on a replacement phone. Every everyday action must work offline. The owner confirmed pricing **per camper**. Two full campers at ₹40 each cost ₹80. Returning empty campers affects inventory only.

The owner chose the three-tab redesign, automatic Google Drive backup and a fresh database. Deliveries and returns are independent. The owner needs to see how many campers remain with each customer and in total. Timing and interaction defaults below are proposals.

## A day on the route

Use a light background, dark text, one strong blue action per row, readable amounts and text labels alongside status icons. Use at least 48 dp touch targets, scalable text and high contrast outdoors. Support English and Hindi throughout, including PDF labels. Let the owner change language in Settings without changing names or addresses.

    Today · 21 Dec                          Settings
    12 remaining                 28 delivered
    46 campers with customers              View
    Search name, mobile or address
    Remaining (12)       Done (28)       All

    Ramesh Kumar                      ₹450 due
    Civil Lines · 2 to deliver · 3 with customer
    [ Delivered ]   [ Change ]   [ History ]
    [ Record return ]

    Saved on phone · Waiting for internet
    Today               Customers           Bills

- Open on Today. Keep date navigation with a clear return to Today. Use India calendar dates throughout. Show daily, alternate days counted from the start date, weekly on the starting weekday, or selected weekdays. Save edited start dates. Hide future starts from Remaining. Flag incomplete schedules for review and keep customers reachable via All. Show actual recorded stops under Done even on an unscheduled day.
- Delivered saves the displayed full quantity. It never assumes a return or payment. Show “2 delivered · 5 with customer · Undo” for ten seconds. Change lets the owner enter a different quantity, actual returns and an optional payment in one save. Default returns to zero. Keep Edit in Done.
- Record return is available from the route and passbook even before a delivery, on a day off or after the customer is archived. Show the current count, ask how many were collected and preview the new count. Default to today and support backdating. Allow multiple returns per day. A return alone never completes a delivery, adds a charge or changes a payment.
- Keep one delivery per customer per day. Block repeat taps and enforce uniqueness in SQLite with a unique customer and date constraint. For an additional drop, edit the day's total. Show the existing entry before editing. Undo reverses only this save, including linked entries, in one transaction. Editing quantity preserves recorded payments. After a failed write, retain the inputs and offer Retry.
- Customers lists everyone active, even when off schedule. Keep Add customer, Edit, contact saving, Call and WhatsApp. Ask for name, mobile and price per camper first. Default to one camper daily starting today. Keep address and scheduling options easy to expand. Archiving hides a customer from the route while retaining access to history and any balance in Bills. Hide development tools in release builds.

## A customer's passbook

Tap History on a route row or a customer's name in Customers to see their passbook immediately. Put entries before profile details. Default to this month through today. Offer Last month and Custom dates with inclusive boundaries.

    Ramesh Kumar                    Call · WhatsApp
    This month · 1–21 Dec          2 with customer
    Last month’s dues                           ₹0
    30 campers delivered                   ₹1,200
    Paid so far                        ₹750
    Still due                              ₹450
    [ Make bill ]           [ Got paid ]
    21 Dec   2 × ₹40    2 returned            ₹80
    20 Dec   Payment received               −₹250

- Bills opens a searchable list of balances with Due, Settled and Credit filters. Show the month, opening balance, new charges, payments and closing balance. Label earlier periods “As of [date]”. Provide Make bill directly on each row and in the passbook. Always show the period before generation.
- A single tap generates a local PDF preview, even offline. Include the business name and phone from Settings, customer, dates, daily quantities and rates, returns, payments and totals. Use Rewa Routes as the default heading and omit an unset business phone. Share via the Android share sheet, including WhatsApp when available. The owner chooses the recipient. Never automatically send a bill. PDF failure leaves the on-screen statement usable. Offer Retry.
- A bill is a dated account statement. Regenerating one never creates a new charge. Recalculate from the same ledger as the screen. Include the generation date so corrected statements can be distinguished. No tax invoicing, payment gateway or automatic collections in this release.

## Money, inventory and a clean start

Keep Expo, React Native, NativeWind, Redux and SQLite. Initialize and migrate the database once before screens or backup workers use it. Use SQLite transactions as the source of truth and refresh Redux after commits.

- Store amounts as integer paise. Snapshot the per-camper rate on each delivery. A customer price change affects future entries only. Show the rate for backdated entries and allow correction. Keep a dated payment ledger per customer with positive amounts, partial payments, advances and traceable corrections. Got paid opens a blank amount field for today and asks “How much did they pay?” Show the remaining balance as they type and offer Paid in full to fill in the outstanding amount. Allow editing the amount and date, and confirm any overpayment as credit. Derive status from the balance.
- Opening balance is all earlier charges less earlier payments, including any agreed opening adjustment. Closing balance adds period charges and deducts period payments. Display negative amounts as credit. Keep inventory separate from money.

### Campers with customers

- Track dated deliveries and returns separately. A combined save links the return to its delivery for editing and undo. Count it exactly once. The running count is campers already with the customer at setup (optional, default zero), plus full campers delivered, minus actual returns. The opening count adds no charge. Carry the count across months and show it even when the bill is paid.
- Tap the total on Today to see everyone holding campers, highest count first, including archived customers. Tap a name for dated movements and a running count. Show each date's count at close of day for historical views. Include opening counts and every movement in backups.
- Returns can exceed the day's deliveries, up to the number held. Validate affected day-end counts after edits, backdating and undo. If an entry would make a count negative, keep the inputs and explain how to fix it. For example, “Ramesh has 3 campers. Check the return quantity or correct an earlier delivery.” Never silently discard a return or reduce another customer's balance.

### First launch

- Create a new, versioned SQLite database in a separate file. Leave the old demo file untouched and excluded from the live app and backups. No legacy import or automatic sample data. On an empty phone, show Add first customer and Restore a backup. Never reset the new database on restart, update or date change. Future schema upgrades preserve all live records.

## Settings and customer lists

- Open Settings from the gear. Put English and हिन्दी at the top, apply the choice immediately and remember it on this phone. Use “Got paid” / “पैसे मिले” in the customer account and Bills. Save only after an explicit tap on Save payment.
- Keep Import customers, Export customers and Download sample CSV exclusively under Settings → Customer list. Keep Google Drive backup separately accessible below them.
- Provide a sample UTF-8 CSV. Use the same columns for import and export in both languages. Include name, mobile, address, usual delivery quantity, price per camper and campers currently with the customer. The last count becomes the opening count for new customers without creating charges. Default new schedules to daily from today. Exclude transactions, payments and bills. For full recovery use the Google Drive backup.
- Before adding anyone, preview valid rows, flag invalid rows by line and skip mobile numbers already present or repeated in this file. Never overwrite a customer. Require confirmation of how many will be added. Apply the accepted rows together, update the route and camper counts and queue backup. Warn that exported files contain private customer details.

## Backup and recovery

**Approaches.** The owner chose Google Drive because one person needs recovery on another phone. A MongoDB backup service would require a hosted API and account management. Live multi-phone sync would also require conflict resolution. Both remain outside this release.

1. Offer “Connect Google Drive”, “Restore a backup” and “Use offline” on first launch. Explain what is saved. Allow setup later. Use a native Google sign-in development build, the existing Android package identity and signing certificates for each build. Enable the Drive API in the same Google Cloud project across releases. Request only [Drive app data access](https://developers.google.com/workspace/drive/api/guides/appdata). Keep tokens out of SQLite exports and logs.
2. Mark a durable revision pending in the same transaction as each change. Combine nearby edits into a single upload after about 30 seconds online. Retry on reconnect, foreground, launch and eligible [Android background work](https://docs.expo.dev/versions/v54.0.0/sdk/background-task/). Android controls background timing. Provide Back up now. Never block delivery saves on sign-in or network access.
3. Upload a versioned, consistent snapshot of all business data, including settings, schedules, customers, deliveries, opening counts, payments and returns. Exclude cached PDFs, credentials and device-specific jobs. Verify checksum and revision before marking success. Keep the latest seven verified versions. Never prune the last good copy on failure. If edits arrive during upload, keep them pending. Show the last verified time and connected account. Distinguish offline, full storage and expired access with one next action each.
4. Before the first upload or account change, check for existing backups. Never let a blank installation replace a backup. On a new phone, sign in with the same account, show dates and record counts, and offer the latest valid version or an older one. If local records exist, explain replacement and require confirmation. Stage and validate schema, checksum, counts and relationships in isolation. Take a local recovery copy, pause writes, replace transactionally and reload. Roll back on failure. Do not merge datasets. If another phone has uploaded a newer snapshot, pause and ask which copy to keep.
5. Disconnect stops future uploads and leaves local data intact. Explain that changes since the last successful backup are only on this phone and that deleting Drive app data removes cloud recovery. No Drive access is required for regular use.

## Release checks

- Check both languages across restarts, full and partial payments, CSV round trips with Hindi names and quoted addresses, repeated numbers, missing fields, malformed rows, cancel and failure without partial writes.

- An owner can add a customer, deliver, undo, record a partial payment, find history and generate a bill without training. Test Hindi and English on a small Android screen with large text. Check the PDF offline, including Devanagari names and multi-page histories.
- Test ₹40 × 2, a ₹50 payment and a later rate change. The original charge stays ₹80 and ₹30 carries forward. Check excess payments, corrections, month boundaries, empty-only returns, duplicate taps and schedule changes.
- Start at zero, deliver 2, deliver 3 more the next day and collect 4 on a day without delivery. Expect 1 camper held and exactly 5 charged. Verify multiple returns, archives, opening counts, negative-count prevention, corrections, undo and the total across customers.
- Test fresh installs and phones containing an old demo database. Verify no sample or legacy records appear, and real entries survive restarts and upgrades even with fewer than ten customers. Compare counts and balances before and after restoration.
- On signed Android builds verify the [Google sign-in configuration](https://docs.expo.dev/guides/google-authentication/), failed uploads, revoked access, no network, process restart and a replacement phone. Confirm a corrupted or newer unsupported snapshot cannot erase local records. Compare restored balances and generated statements with the originals.

The builder can choose component names, the PDF rendering library and the snapshot encoding after testing Hindi output and recovery on Android. No change to the existing Android application ID or signing identity is planned.
