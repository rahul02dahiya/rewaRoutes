# Role-based screens and offline behavior

## Screen map (UI wording examples, final names deferred)

Shared login: mobile number + password, customer registration entry only. Registration: Name, Mobile number, Address, Password required. One supplier auto-attached, no choice list. After form submit: "Waiting for approval"; owner approves in mobile Pending Requests. Rejected status explains to contact owner; no financial/history access until approval. No OTP, maps, location or optional required-field bypass.

Owner (existing interface retained): Today (Remaining/Done), Customers, Bills, Orders, Pending Requests for customer approvals and pending emergency requests (clear distinct labels), Drivers/Assign, Settings. Choose driver from registered active list, individual/bulk/all eligible assignments with count; can record delivery and returns personally. View and Share bill, record cash/UPI manually, rate edit, clear sync status; no duplicate banners. Keep minimum number of navigation tabs (group less frequent items in settings/more).

Driver: assigned dates/list only, customer name, address and requested qty needed for delivery, Delivered/Return actions; pending sync indicator and Settings/Sync Now. No customer registration approval, full roster or rate/financial info.

Customer: Home (next delivery, campers held, amount due, current rate); Order Now (date/quantity; pending approval for extra); schedule (daily/alternate/weekly/custom, skip date); orders with Cancel until delivered; history/bills/payments, business UPI info. Customer online writes only. Cache reads with clear last-updated status; no display of stale info as latest.

## Easy language requirement

Use ordinary familiar language on all user-facing screens; short simple visible text, accessible labels, Hindi/English support consistent with existing app. Examples only, not final naming: "Waiting for approval", "Order confirmed", "Delivered", "Payment received", "Already paid", "Amount due", "Sync now", "Saved on phone", "Not synced yet", "Try again". Never display technical terms such as legacy settled, idempotency, token, ledger, transaction rollback or cursor. Errors explain next action ("You're offline. Connect to the internet to place an order.") instead of code. No final nomenclature changes until user reviews options. UI must remain uncomplicated.

## Offline sync: owner & driver

- Local SQLite role partition and durable local_outbox (op_id, command, entity_id, expected_version, local_time, retry/status). Apply optimistic local view and queue record atomically; pending delivery not server-confirmed. Driver cache only assigned data.
- On network reconnect, app foreground or after a local edit when online, automatically run single sync routine (network status via NetInfo). Settings has manual Sync Now, same routine/queue; prevent simultaneous manual+auto attempts, show pending count, last successful sync and status. Retry transient failures with bounded backoff; preserve queue across crash/app restart. No deleting pending changes automatically.
- Authenticated bootstrap + incremental cursor pull, push idempotent commands, server validation against latest membership/assignment/order version, then refresh canonical rows and tombstones. No last-write-wins on deliveries, cancellations, payment or rates. On conflict show exact issue and let owner reconcile. A customer cancellation that wins server race blocks stale offline delivery charge; owner needs explicit correction only after verifying physical delivery.
- On driver reassignment remove cached assignment, reject stale action. Expired/revoked session pauses sync; reauthenticate, preserve unsent legitimate work privately. Logout clears readable data for account and deactivates push token; warn before abandoning unsynced work.
- Customer reads cache scoped to account/range/last updated. Refresh on app open, pull-to-refresh, after write and notification tap; no offline command queue. Offline writes disabled with clear message.

## Test cases

Zero duplicate on reconnect and repeated Sync Now; offline deliveries/returns survive app kill; no unassigned data to driver; approved account visibility only; account switch clears old cache; cancel vs deliver race; reassignment while offline; failed sync retry; simple multilingual labels and correct preview/current bill.
