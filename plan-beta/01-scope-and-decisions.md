# Beta scope and decisions

## Confirmed for this release

| Topic | Decision |
| --- | --- |
| Scale | One business, owner is also manager and delivers, one occasional driver; maximum around 200 customers. Support listing more registered drivers without multi-business complexity. |
| App | One existing React Native/Expo Android app. Server decides role: Owner (also admin/manager for this business), Driver, Customer. No separate APK. |
| Backend | TypeScript, Hono, Cloudflare Workers and D1. Owner/driver local SQLite, automatic sync on reconnect, manual Sync Now in Settings. Customer online for all writes; cache bills/history read-only. |
| Registration | Four mandatory fields: name, valid mobile number, one typed address, password. Automatically associate with the one business; no supplier selection/search. No maps or current-location collection until later update. |
| Approval | New customer registration is pending. Owner's mobile app Pending Requests includes new accounts; owner approves before customer can order or read financial/account data. Prevent automatic claim of imported history by phone. No OTP/SMS. |
| Staff | Prior agreed CLI provision/reset for privileged staff accounts remains; active registered drivers appear in owner list. Owner only has full operations and payment/rate privileges; driver has assigned tasks only. |
| Assignment | Owner manually chooses driver from active list; individually assign, bulk assign selected or all eligible deliveries for selected date. Owner can directly deliver instead. |
| Order logic | Carry forward recurring auto-confirmed, emergency/extra requires owner approval, regular rate for extra, cancellation before delivered only. Today/tomorrow/date and daily/alternate/weekly/custom days. |
| Money | Default INR 40 (4000 paise) in non-secret config. Owner can negotiate per customer; retain actual delivery rate. Owner confirms cash/external UPI manually. No in-app banking/gateway. |
| Bills/FCM | Prior agreed first-of-month dynamic previous-month bill notification, without stored bill table or PDF. Android FCM only; customer/owner updates as relevant. Implement after core flow. |
| UI text | All user-facing words must be easy, short and unambiguous, for customers, owner and drivers. Internal implementation/role names not exposed as jargon. Final nomenclature deferred for explicit owner review. |
| Legacy | Manual customer data migration later, settle old history before fresh account registration; keep full old backup privately. No automatic phone match or cloud overwrite. |

## Not in Beta

Future [plan/](../plan/README.md) remains the larger plan: multi-tenant businesses, global admin vs business owner/manager, searchable supplier list, web Shadcn dashboard, more complex infrastructure. No location/map pin, iOS, payment gateway, Meta APIs, SMS/OTP or online staff provisioning. No actual data migration/build/deployment until separately approved.

## Acceptance

- Owner can run current delivery/return/customer/billing duties, approve new customers and assign driver only when needed.
- Driver cannot see unassigned customers, prices, bills or payment controls.
- Customer cannot see another customer, update a rate or payment, or act until approved; registration fails if any mandatory field missing.
- Offline owner/driver records sync without repeats or silent conflicts; manual Sync Now is not a restore or duplicate upload.
- All UI uses familiar words. Technical names decided later; do not implement nomenclature changes yet.
