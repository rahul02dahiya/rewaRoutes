# Beta implementation and release steps

Do not build or write application code from this documentation task. Start later on a new feature branch based on working app; keep future plan unchanged.

1. **Foundation:** Hono Worker with D1 dev database, migrations, Zod DTOs, config defaults, three roles. CLI owner/driver provisioning (no public staff signup), secure password hashing + sessions, verify Workers CPU and quota; public four-mandatory-field customer registration and activation endpoint. Single business, no selector.
2. **Owner:** pending customer approvals and emergency orders in existing app, active driver listing, individual/bulk/all selected-date assignment, existing customer/rate/return/payment/bill functions. Driver sees only assigned work and can mark delivery or returns. Owner self-delivery supported.
3. **Customer:** simple login/register/waiting screens; own data, current rate, schedule, skip, extra order, cancel before delivered, history/payments. Online-only mutations. Use easy labels and confirm nomenclature before final UI naming.
4. **Transactions:** recurring generation, guarded state changes, unique fulfillment, ledger and rates, manual payment. Validate concurrent cancellation/delivery, duplicate replay, same-day extra order, multiple driver assignments and returns.
5. **SQLite sync:** offline scoped cache + outbox for owner/driver, auto reconnect and manual Settings Sync Now, scoped cursor, retry/conflict handling. Cached customer bills/history only. Preserve current v1 register and private full backup.
6. **Notifications and monthly bill:** FCM (no SMS/Meta), Expo Notifications native FCM token, device lifecycle, safe notification targets, durable outbox. Daily bounded job checks first day IST to calculate previous month dynamically; no stored bill table. Test on real Android once authorized to rebuild native APK with existing package/signing.
7. **Manual migration and pilot:** old history settled first, manual customer data transfer, no auto account claim. Keep full private v1 backup and reconcile count/held/charges/payment before switching; no real data in public repo. Use synthetic staging, owner and one driver, small customer pilot; rollback plan and verified restore. No dashboard/multi-business implementation, no map permissions.

## Minimal cost / security gates

Workers Free 100k requests/day and limited CPU, D1 daily read/write and storage limits; 200 customers is reasonable initial scale but measure actual activity and secure auth CPU. Avoid frequent polling, paginate and cache; FCM free delivery, no WhatsApp/SMS/payment charges. Queue optional: for tiny beta use DB outbox + bounded cron/worker dispatch. Free queue 10,000 ops/day is about 3,333 standard delivered queue messages before retries, not 10,000 messages; no auto-upgrade to paid. Official docs https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/queues/platform/pricing/ ; https://firebase.google.com/products/cloud-messaging ; https://docs.expo.dev/push-notifications/sending-notifications-custom/ .

Authorization on each backend mutation/query, auth rate limit, secure KDF and token rotation, FCM keys stored only server-side, no raw customer export or private credentials in Git. Avoid exposing another user through cache, notification or unauthorized order ID. Preserve data when updating installed APK; don't uninstall to fix signing mismatch. Manual production deployment/build only after requested and verified.

## Release acceptance

- Four mandatory fields, approval visible owner mobile, no public privileged registration.
- Three role views controlled by backend, route/API cross-account/staff tests.
- Bulk selected/all eligible assignment without changing delivered/cancelled/rejected rows.
- Owner/driver offline duplicate/concurrent conflict tests, reconnect, manual Sync Now, durable pending changes on crash.
- Owner rate edit shows customer current value without changing historical charges; owner verified cash/UPI only; monthly full prior calendar period and notification dedup.
- Actual Android tests and regression for existing register, backup, bill preview and payment history; no test with live customer data in repo.
- Map/location and larger future architecture remain deferred. Internal nomenclature options to be presented separately, not chosen now.
