# Product requirements

## Confirmed scope

- Single Android React Native/Expo app; login determines the interface. No separate customer APK. Keep current manager functionality (customers, delivery calendar, delivery/return entries, camper counts, payment history, bills, edits and archive) available.
- A web admin/dashboard (Shadcn Admin, React, TypeScript, Vite, Tailwind) consumes the same backend. Platform Admin can inspect businesses. Owner and Manager have equivalent business-level operational permissions for v2. One business can have several managers, owners where provisioned, and delivery people. Owner/manager may also deliver themselves without needing another account. A delivery person sees only assigned deliveries.
- Customer self-registration only: name, mobile number, single address, password, and selection from a searchable active water-supplier list. Mobile number plus password logs in. Staff and administrator accounts created/reset through authorized CLI, not public online registration or password reset. No OTP/SMS.
- Customer can inspect own rate, quantities, delivered/returned history, campers held, amount due, bills, payment dates/history; place orders for today, tomorrow or a chosen date; choose daily, alternate-day, weekly, or selected weekdays; skip a day; and request an extra/emergency delivery outside the normal schedule. Regular recurring orders auto-confirm. Emergency/extra requests need manager approval. Cancelling is allowed until actual delivery (including accepted/assigned), not after. No extra emergency fee.
- Customer-specific rates set by manager, default INR 40 per camper from a non-secret config constant (4000 paise). Registration displays the backend-provided default. Renegotiated rates visible in customer app; historical delivery rates remain unchanged.
- Cash and external UPI supported; business UPI ID displayed, no payment gateway in app. Only owner/manager records confirmed payments (amount, date, mode). No bank integration.
- On the first day of every month IST, calculate previous calendar month's bill from actual ledger and send a push notification to customer. No persisted monthly bill table or PDF storage. Bills generated on demand, current accounting retained.
- Manager/assigned delivery staff offline-capable, customer online-only for mutations; read-only cached bills/history allowed, never presented as fresh when stale.
- Android push notifications via Firebase Cloud Messaging, with Expo Notifications; no messaging integrations.
- Manual migration later; no automatic claim/link of legacy history. Settle legacy accounts before fresh registration where needed, preserve old backups privately.

## Roles and use cases

| Actor | Required actions | Visibility |
| --- | --- | --- |
| Admin | Inspect business list and business summaries | Platform-wide, read-only by default for product UI; CLI provisioning separately authorized |
| Owner | Manage customers, rates, schedules, orders, assignments, deliveries/returns, payments, bills and business profile | Own business |
| Manager | Same operational rights as owner; can self-deliver or assign staff | Own business |
| Delivery staff | View assigned work, record delivered/returned quantity and status on assigned work | Assigned customer/order data only |
| Customer | Register, login, view own balance, request/cancel, change schedule/skip, view bill/history | Own linked customer profile only |

## Acceptance criteria

1. A customer of business A cannot read/write customer B or business B by changing URL, request body, token claim, or local storage.
2. Staff A cannot read unassigned deliveries, financial ledgers or other tenants. Owner/manager can complete own deliveries without assigning a separate person.
3. All registration uses server-bound customer role; a caller cannot set rate, business privileges or initial financial balance.
4. Repeating a network request, refreshing the app, or re-running a schedule job does not create duplicate orders, deliveries, payment entries or billing notifications.
5. Cancellation and delivery racing must have one accepted state transition; rejected/voided orders never silently charge the customer.
6. On 1 March, February's actual calendar range is calculated (including leap year), never 30 fixed days. Old-rate deliveries keep old prices.
7. A phone with no internet can record permitted staff activities locally and later reconcile; customer writes when offline are blocked with clear UI.
8. Public repo contains no real customer records, passwords, tokens or exports.
