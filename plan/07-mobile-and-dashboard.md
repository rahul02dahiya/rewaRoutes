# User experience and dashboard

## Single Android app

Use Expo Router and server-returned identity to choose navigation; no client-selected role can grant access. Maintain familiar manager register, compact controls and existing bill preview. Proposed screen map:

- Shared: splash/session restore, login, customer-only Register, searchable business picker, pending verification, Settings/logout.
- Owner/Manager: Today deliveries, Orders inbox (pending emergency / confirmed / assigned / delivered / cancelled), Customers and rates/schedules, Bills and customer history, payment recording, assignment picker, settings/UPI/status, sync health. Existing functionality, including record corrections, delivery calendar, View and Share bill preview with Download/Share, should regress-test unchanged.
- Delivery staff: Assigned Today, date selector, detail with needed address/quantity, delivery/return mark and sync pending indicator. No customer directory, rates, bill history or payment operations. Offline cached assignments only. Owner/manager can self-deliver without switching role.
- Customer: Home with next delivery/current rate/held/due; Order Now (today/tomorrow/date, quantity; extra request pending); schedule (daily, alternate, weekly, custom days, start date and skips; cancellation until delivered); history (actual delivery/return/payment status and dynamic month selector); UPI info; profile single address; logout. Customer online-only actions; cached bill/history explicitly show last updated and no offline submit.

```text
CUSTOMER HOME                   ORDER NOW
RewaRoutes   [Profile]          Select date: Today / Tomorrow / Pick
Supplier: selected business     Quantity: [-] 1 [+]
Next delivery: 27 Dec           Rate: Rs 40 each (from API)
Held: 1   Due: Rs ...           [Place order]
[Order Now] [My schedule]       Request pending until accepted
Home | Orders | History
```

```text
MANAGER TODAY                    ORDERS
RewaRoutes   [Settings]          Pending | Confirmed | Assigned
Date [<] Today [>]               Customer / today / qty
[Remaining] [Done]               [Accept] [Reject] [Assign]
Customers                         Status updates and sync indicator
Today | Orders | Customers | Bills
```

Backend state always wins; handle 409 with refresh/explanation, no silent retries on domain conflict. Preserve accessibility and large touch targets, clear empty/loading/offline/error states. Display prices using server value; distinguish scheduled/confirmed/actual delivered; never imply held camper equals current month deliveries.

## Web dashboard: approved Shadcn Admin

Reference: https://github.com/satnaing/shadcn-admin. Use upstream UI under its verified license; review dependencies, retain required notices, strip mock authentication/data/unneeded demo pages, keep no third-party SaaS requirement. React + TypeScript + Vite + Tailwind + shadcn/ui. Public website only login and sanitized entry if needed; authenticated dashboard backed by same Hono endpoints; no direct DB key, no secret client-side env variables.

- Global admin: business directory, select business read-only overview, counts of active customers, current orders, recent operational health. No unapproved cross-business edits.
- Owner/Manager: own-business dashboard (today planned/completed/pending and held campers; total due, collection; filters), customer table with search, status and rate edit, orders queue with assignment/status, delivery ledger, payments, month bill report, business profile, role staff list and sync conflict review. Staff creation/reset remains trusted CLI; show no public registration link for staff.
- Delivery/customer UI remains primarily Android; dashboard restricted to authorized admin/business operators.
- Data tables paginated server side, filters query-scoped, charts simple aggregates with date selection. No PII in analytics or static pages; chart totals derive ledger, not an independent calculation.
- Use shared API types and monetary/date formatting, not native Expo UI code. Keep current brand, minimal layouts and mobile responsiveness for manager browser use.

## Acceptance

Test all roles on actual Android with account switch, login expiry, permission changes, stale cache and FCM notification deep link. Dashboard route guards plus backend enforcement; test direct URL and crafted requests; mobile and web equality for rate/held/due. No need to copy entire existing UI from scratch.
