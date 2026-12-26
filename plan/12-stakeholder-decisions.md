# Stakeholder Q&A — decisions from 26 December 2026

This is the decision record, not a new requirements negotiation. Later explicit corrections take precedence over earlier ideas. Items below marked **Confirmed** are agreed in the conversation, **Proposed** are engineering suggestions; **Open** are not yet decided. Do not invent a feature or treat a question as approval. The requested output today is Markdown planning only.

| Question | Decision / answer | Status |
| --- | --- | --- |
| Separate owner and client apps? | One RewaRoutes Android app; role from authenticated user controls interface. Keep existing manager workflow. | Confirmed (supersedes two-app initial idea) |
| Language/hosting? | TypeScript + Hono on managed Cloudflare Workers, D1. No personal VM; aim for zero cost small-scale, about 15k monthly transactions. | Confirmed |
| Web dashboard? | Open-source Shadcn Admin, React/Vite/Tailwind; same API. | Confirmed |
| WhatsApp/Messenger/IG/Facebook? | Completely separate project, not part of RewaRoutes. | Confirmed |
| Firebase? | Android FCM notifications only; not cloud database or SMS authentication. | Confirmed |
| Roles? | Global Admin across all businesses, business-specific Owner/Manager, Delivery Staff, Customer. Multiple admins/members supported. | Confirmed |
| Admin vs Owner? | Admin checks all businesses; Owner and Manager check/manage only their business and currently have same operational options. | Confirmed |
| How do staff register? | Authorized CLI only, no public creation for admins, owners, managers or staff. | Confirmed |
| Password resets? | Contact administrator/developer; controlled CLI reset. No SMS, OTP or public self-reset. | Confirmed |
| Customer register? | Name, mobile, single address, password; searchable business list and selection. Customer login via mobile/password. | Confirmed |
| Customer data scope? | Own profile, camper count, history, bills, rate, orders only; cannot change financial fields. | Confirmed |
| Customer account approval? | Manager verification suggested to prevent old data/identity claims; new customer activation workflow must be verified with user before release. | Proposed |
| Delivery staff scope? | Only assigned deliveries (needed customer details and return status), not own business entire register. | Confirmed |
| Owner/Manager self-delivery? | Yes; currently same person often owns and delivers, occasionally sends worker. Can mark status/update payment and assign person. | Confirmed |
| Customer regular order/schedule? | Choose today/tomorrow/date, daily, alternate-day, weekly, selected days; skip, change schedule. | Confirmed |
| Sudden extra order? | Separate request, does not permanently change regular schedule. | Confirmed |
| Approval? | Recurring orders auto-confirm; only emergency/extra orders require confirmation. | Confirmed |
| Cancellation? | Customer can cancel before delivered, including already-confirmed work; cannot cancel after delivered. | Confirmed |
| Emergency fee? | Normal customer rate, no surcharge. | Confirmed |
| Rate? | Per-customer negotiated rate set by manager, default INR 40 in non-secret config; updated value shown in customer's app. Preserve old actual rates on ledger. | Confirmed |
| Payment? | Cash and external UPI ID; no app payment gateway/auto verification. Manager records amount paid and date/mode. | Confirmed |
| Billing cadence? | On first of each month generate previous calendar month amount, send customer app notification. | Confirmed |
| Store monthly bills? | No separate bills table or persisted bill/PDF. Dynamically calculate from ledger, notification only on first. | Confirmed (supersedes proposed bill table) |
| Offline? | Manager/delivery staff offline-capable; customer actions require internet, cache bills/history for reads. | Confirmed |
| FCM token? | Device_tokens in D1, individual user/device rows; updated token, deactivate on logout. Separate from login access tokens. | Confirmed |
| Legacy history? | Manual controlled migration later, only needed customer data directly in DB; settle old history and then get fresh registration. No automatic old-record linkage. Preserve private backup. | Confirmed |
| Documentation? | Multiple detailed Markdown files under plan/ in repo; no implementation/build yet. | Confirmed |

## Open implementation questions (don't block documentation)

- Verify whether approved registration requires manager action vs immediate creation without history access; how to verify identity without SMS when old number duplicates (manual review, no automated account linking).
- Customer account password recovery/credential change workflow: user explicitly outlined admin/manager manual reset; recommend same assisted recovery for customers but confirm if separate workflow wanted.
- Ship exact order rules for future one-off requested days, order quantity adjustment and schedule change effective dates, partial fulfillment and same-day multiple deliveries; confirmed emergency approval/cancellation before delivery are fixed. Determine staff return scope for previously held campers when no order that day (manager-directed assignment).
- Confirm who may correct/void old entries, whether bills show credit and post-close corrections; current dynamic ledger means old view recomputes.
- Monthly notices for zero-amount/no-history/disabled customers, start time, push wording, lock-screen amount visibility and retries.
- Business creation/disable and visibility of Admin global inspection; proposed CLI provisioning, global read-only product dashboard; no authorization for admin to silently edit other businesses.
- Auth implementation secure password KDF feasibility within free Worker CPU; choose vetted auth design or discuss cost before production. Session expiry/offline re-auth durations, retention and abuse rate limits to tune after tests.
- Manual cutover source and mapping: confirm the exact settled-customer list and held balance baseline privately at migration time, not in public plan.
- Production quota and region, actual budget escalation policy, real device pilot, service limits, rollback and retention.

These are review prompts, not requests for more user input now. Bring up only when beginning the dependent implementation phase. Keep the confirmed scope intact.
