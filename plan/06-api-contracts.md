# REST API planning (v1 contract draft)

Base `/api/v1`. All private routes use authenticated session, scoped membership, schema validation, no client-controlled privilege. JSON UTF-8. Success envelope { data, version?, nextCursor? }; error { error: { code, message, requestId, details? } }. ISO dates (IST business day), UTC timestamps, integer paise/qty, stable IDs. No sensitive details in errors. Use bounded cursor pagination and filter allowlists. Mutations accept Idempotency-Key (UUID), expected version where relevant; 409 conflict includes permitted current state. HTTP 400 malformed, 401 expired auth, 403 forbidden, 404 missing or deliberately hidden cross-tenant object, 409 conflict, 422 domain validation, 429 rate limit, 503 transient. Public directory rate-limited and sanitized.

## Route inventory

| Method & path | Role | Request / result |
| --- | --- | --- |
| GET /businesses/public?q=&cursor= | public | active id, name, area only |
| POST /auth/register | public | businessId, name, mobile, address, password; pending or active customer account |
| POST /auth/login | public | mobile,password; access/refresh or web cookies, scoped profile |
| POST /auth/refresh | session | rotate refresh; new access/refresh |
| POST /auth/logout | authenticated | revoke session + current device token |
| GET /me | authenticated | id, role, permitted business/customer scope |
| GET /admin/businesses | admin | paginated all business summaries |
| GET /admin/businesses/:id/summary | admin | authorized totals, operational status |
| GET/PATCH /businesses/:id/profile | owner/manager | name/contact/UPI as allowed, version |
| GET/POST /businesses/:id/customers | owner/manager | search/filter/paginate; create manual customer no user login |
| GET/PATCH /businesses/:id/customers/:cid | owner/manager | profile, rate, active, opening with validation; approval separate |
| POST /businesses/:id/customers/:cid/approve | owner/manager | verified registration, no auto legacy claim |
| GET /customer/me/summary | customer | own held, due, rate, next delivery and payment info |
| GET/PATCH /customer/me/profile | customer | own profile/address fields per policy |
| GET/PUT /customers/:cid/schedule | owner/manager or scoped customer | frequency, weekdays, qty, start date/version |
| POST /customers/:cid/schedule-exceptions | same | day, skip/quantity, operation ID |
| GET /orders?from=&to=&status=&assignee=&cursor= | scoped | owner/manager all own; staff assigned; customer self |
| POST /orders | customer or manager | own customer (derived for customer), requestedDay, qty, type emergency |
| POST /orders/:id/confirm | owner/manager | approve pending with version |
| POST /orders/:id/reject | owner/manager | reject pending, optional reason |
| POST /orders/:id/cancel | customer own or owner/manager | version; nonterminal before delivered |
| POST /orders/:id/assign | owner/manager | assigneeId, version |
| POST /orders/:id/deliver | manager/owner or assigned staff | qty, returned, businessDay, version |
| POST /entries/returns | manager/owner or staff assigned | customer/order context, qty, day |
| POST /entries/payments | owner/manager | customer, amountPaise, cash/upi, paymentDay |
| POST /entries/:id/correct | owner/manager | reason/expectedVersion, replacement data |
| GET /customers/:cid/history?from=&to=&cursor= | owner/manager or self | scoped actual entries, rates, dates, balances |
| GET /customers/:cid/bill?month=YYYY-MM | owner/manager or self | dynamic bill totals, entry calendar, actual payments/delivery lines |
| GET /reports/summary?from=&to= | owner/manager | aggregate business operational and payment totals |
| GET /staff?role=delivery_staff | owner/manager | active members for assignment |
| POST /devices/register | authenticated | installation ID, native FCM token, platform=android |
| POST /devices/deactivate | authenticated | revoke own installation |
| GET /sync/bootstrap | manager/staff | role-scoped snapshot + cursor, paginated |
| GET /sync/changes?cursor= | manager/staff | authorized delta + tombstones |
| POST /sync/push | manager/staff | bounded array of typed idempotent commands; result per operation |

No generic privileged registration, role change, database proxy, direct payment-gateway route, customer offline mutation or public staff reset. Canonical business scope may be resolved via route or selected authorized membership; server validates all IDs against it. Staff returns require assigned order/customer relation, not broad customer lookup.

## Example payloads

```json
POST /orders
{"requestedDay":"2026-12-27","qty":2,"type":"emergency"}
201 {"data":{"id":"order-id","status":"pending","qty":2,"requestedDay":"2026-12-27","version":1}}
```
```json
POST /orders/order-id/deliver
{"expectedVersion":3,"qty":2,"returned":1,"day":"2026-12-27"}
200 {"data":{"id":"order-id","status":"delivered","version":4,"entryId":"entry-id"}}
```
```json
409 {"error":{"code":"ORDER_ALREADY_DELIVERED","message":"This order has already been delivered.","requestId":"request-id"}}
```

Proposed naming; actual schema linted against shared Zod DTOs. Success responses contain only scoped data. Never expose password/session hashes, FCM tokens, entire raw internal sync change rows or other tenant/business private settings. Pagination indexes match database plan.
