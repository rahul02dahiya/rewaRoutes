# Orders, assignment and ledger

## Order workflow

Recurring orders from a customer's current daily, alternate, weekly or custom weekday schedule are auto-confirmed. Generate idempotently for the relevant day/short horizon. Derive using IST dates and start anchor; a skipped/cancelled recurring occurrence must never be regenerated. Extra/emergency order (today/tomorrow/selected date outside regular schedule) starts pending; owner accepts/rejects. Extra does not change schedule and uses customer rate. All orders cancelable by customer until delivered, including confirmed/assigned. Delivered cannot be cancelled by customer.

```text
Recurring -> Confirmed
Extra -> Pending -> Confirmed / Rejected
Confirmed -> Assigned -> Delivered
Confirmed -> Delivered (owner delivers)
Pending / Confirmed / Assigned -> Cancelled
```

## Driver assignment

Owner chooses a day/filter, sees eligible confirmed/uncompleted orders and active drivers. Individual Assign or select rows then Assign Selected; Assign All uses visible eligible date/filter subset and confirmation showing count and driver. Do not include pending registrations or unapproved emergency, delivered, cancelled or rejected orders. Never autoassign all future deliveries. Reassign only active orders, with explicit warning to prior driver; old driver loses access. Owner can record delivery directly even if assigned. Driver sees only own assignments and necessary contact/address/qty; cannot change customer/rate/payment. Bulk command is atomic bounded batch for explicit IDs/versions; if stale rows fail, report per-row result or reject all as documented. No silent partially assigned records.

## Actual ledger

Current v1 model: delivery includes qty + returned, return-only, payment. Record actual order fulfillment and rate in integer paise at delivery; never charge on schedule/order acceptance. Default 4000 paise; owner edits customer rate, customer sees updated value, old deliveries unchanged. If extra order same day as regular delivery, support individual order fulfillment; group by day in calendar/history rather than duplicate charges (test v1 one-delivery/date assumption). Camper held = opening + delivered - returned; validate non-negative across affected dates. Owner records confirmed cash or external UPI amount/date/mode; no customer auto-payment/callback. Legacy paid flag means already paid, not known payment date. No hard deletion of financial history: owner correction/void with reason, authoritative recalculation.

## Atomic changes and retries

Every mutation uses actor identity, client UUID idempotency key, entity version and typed data. D1 guards and explicit constraints/trigger enforce valid transition, same actor's scope and unique fulfillment. Write order state, ledger entry, sync event and notification outbox together. SQLite conditional UPDATE matching zero rows is not an error; D1 batch will not automatically roll back just because the guard matched zero. Design a proven trigger/constraint or condition-every-dependent-write strategy and verify failed guard cannot write any side effect; never blindly batch INSERT after unsuccessful UPDATE. 
- Cancel vs offline delivery: cancellation wins -> zero ledger charges, delivery sync events, and delivery notifications; delivery wins -> exactly one each, repeat same op returns same result. Resolve actual physical delivery dispute with owner; no silent overwrite.
- Duplicate payment/retries use same op key; do not charge twice. Distinct intentional payments use separate IDs.
- Reassignment vs stale driver delivery: reject stale scope/version, fetch current assignment. Bulk assignment must revalidate each target.
- Owner approval and activation of new customer commit together; no orders while pending or rejected. Owner sets negotiated price only after role authorization.
- All billing read from authoritative entries; pending offline operation displayed as not yet synced.

## Monthly bill and notifications

First day IST compute previous calendar month (leap/year boundaries) from ledger. Dynamic bill in app, no stored bills/PDF table, notification of previous month amount to customer, dedup event per customer+month; point-in-time amount can later change if owner corrects entry. Keep actual payment dates, delivery marked calendar and existing View and Share if applicable. FCM native token stored per device. New registration and emergency request can alert owner; approval/status/delivery updates can alert customer; new assignment can alert driver. Use persistent outbox and retry; no extra messaging API. If notifications are disabled, core app still works and lists refresh.
