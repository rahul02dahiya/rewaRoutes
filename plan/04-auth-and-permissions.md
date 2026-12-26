# Authentication, authorization and provisioning

## Registration and login

Customer registration is the only public creation path. Search paginated active businesses, select one, enter name, normalized mobile, one address and password; backend validates, sets default rate from config, associates business and creates customer role. Return pending registration until manager verifies new customer (proposed anti-impersonation gate; not automatic old-record claim). No access to historical ledger or ordering while pending. For existing mobile/customer row collision, do not automatically join or disclose records; return a generic contact-manager result, resolve manually. No SMS/OTP, identity proof based on manager's real-world verification; label phone as unverified until verified in person. Admin/owner/manager/staff cannot self-register. Staff uses CLI-provisioned account. Phone+password login for all roles; resolve role and business server-side, not from form. Customer profile only shows current authorized scope.

## Session design (proposed)

- Short-lived signed access token (e.g. 10–15 min), random cryptographic refresh token (e.g. 30 days with rotation), session ID, user ID; validate signature, expiry, issuer and revocation; check latest memberships on sensitive operations. Do not store plaintext credential or password in logs/DB.
- Use reputable password KDF with modern reviewed settings, salted individually; benchmark the chosen implementation on Cloudflare Workers Free before launch. Workers CPU limit is tight for secure password hashing. If no secure option fits, use a vetted managed identity solution compatible with phone+password or agree a paid tier; do not reduce hashing cost below security guidance to fit budget. Account password hashes generated in trusted CLI and verified in backend. Generic authentication errors, rate limit by account and IP, resist enumeration and brute force; never log password or bearer tokens.
- Android access and refresh tokens in `expo-secure-store`, not SQLite or shared preferences. Web uses Secure, HttpOnly, SameSite cookies and CSRF defense for mutations; avoid localStorage credentials. Refresh token hash persisted in sessions, rotate server-side; prevent replay, revoke family if reused. Logout revokes session and deactivates that installation's FCM token; clear local customer cache. Staff offline logout must not discard unsent work silently.
- Password reset: no public reset/email/SMS/OTP route. Contact authorized administrator/developer for reset after identity verification; reset via CLI, invalidate all existing sessions, prompt replacement credential via secure handoff. No staff privilege self-escalation.
- First login and any first-time account switch need online authentication; offline staff mode is an explicitly cached authorized scope with expiry and reconciliation, not an open bypass. Server verifies actual current permission on reconnect.

## Role access matrix

| Resource/action | Admin (global) | Owner / Manager (own business) | Delivery staff (assigned only) | Customer (self only) |
| --- | --- | --- | --- | --- |
| Search public active businesses | Yes | Yes | Yes | Yes |
| View business summaries | All | Own | No | No |
| Create/provision staff | Trusted CLI only | No self-service | No | No |
| Customers & rates, schedules | Inspect scoped business summary only | Full manage | Necessary assigned name/address only | Own profile/rate read; own schedule write |
| Orders | Cross-business inspection, no writes by default | Full status/assignment/corrections | Assigned list/status | Create/see/cancel own before delivered |
| Returns/deliveries | Inspect | Record/correct/self-deliver | Assigned only; record quantities and status | Read own |
| Payments, bills | Inspect as authorized | Record verified payments, reports/bills | No payment access | Read own, no edit |
| UPI business/profile | Inspect | Manage | No | Read own supplier payment details |

Owner/manager operational permissions are equal for MVP; distinct membership roles allow future separation. Admin was clarified as global cross-business oversight, not a per-business role and not automatically an operator. Authorize server-side on every query and mutation; global admin mutation policy remains CLI-only unless later approved. Staff may be assigned to multiple orders, not allowed to access unassigned customer list or bills. Reassignment revokes old scope immediately; sync includes tombstones.

## CLI contract (illustrative, not existing commands)

```text
admin-cli business create --name <business> --area <area>
admin-cli user create-admin --phone <mobile> --name <name>
admin-cli membership create --business <id> --role owner|manager|delivery_staff --phone <mobile>
admin-cli user reset-password --user <id>
admin-cli membership disable --business <id> --user <id>
```

Use interactive masked password prompt, not command-line password flags, env dumps or shell history. Restricted production account/service access, explicit env option, dry-run validation and confirmation for destructive operations, audit actor/time/target. Execute privileged mutations atomically and invalidate sessions when appropriate. CLI only for privileged provisioning and reset; do not expose equivalent public endpoints. Protect credentials, use separate dev/staging/live bindings.
