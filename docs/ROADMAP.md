# QuickGig delivery roadmap

## Delivered — Non-payment product (on main)

All features below are implemented, committed and typechecked on `main`. Backend unit tests pass (34+ assertions via vitest).

| Module | Delivered functionality |
|---|---|
| Auth | Phone OTP sign-in, JWT sessions, role-scoped API access |
| Worker app | Profile, skills, languages, service areas, availability |
| Job discovery | Keyword/category/multi-area/date filters, job details |
| Applications | Versioned agreement acceptance, apply, status tracking |
| Business app | Dashboard metrics, business profile |
| Job management | Create/edit/cancel jobs with venue coordinates validation |
| Hiring | Applicant review, shortlist, accept/reject, headcount-safe assignment |
| Attendance | GPS + photo check-in/out, PostGIS geofence check, evidence endpoint |
| Shift operations | Attendance approval, completed shifts, job completion |
| Verified Work Records | Worker work history, approved hours, business workforce records |
| Reputation | Ratings, reviews, tier progression (Bronze 10 / Silver 50 / Gold 100 shifts) |
| Platform operations | Notifications, audit logs, reports, moderation and verification APIs |
| Offline retry | Client-side attendance queue retried on reconnect |
| Admin | API-only; no admin UI in this delivery |

## Payment scope — explicitly excluded

The following are deferred to a future separately-approved phase and are not present in the codebase:

- Razorpay checkout and verified webhooks.
- Append-only financial ledger and platform fee calculation.
- Worker earnings payable, withdrawals and payout reconciliation.
- Refunds and payment dispute operations.

Hourly rate is stored and displayed as job information only. No money movement is performed.

## Phase B — Integration and release gates (not yet complete)

These are external infrastructure and device-testing tasks, not code changes:

- Apply both SQL migrations on a clean PostgreSQL/PostGIS database.
- Configure Cloudflare Hyperdrive, R2 bucket (`quickgig-media`) and Worker secrets.
- Connect an approved India SMS provider and test OTP end-to-end.
- End-to-end API and concurrency testing (tenant isolation, headcount races, geofence).
- Android physical-device and iOS TestFlight testing.
- Privacy policy, legal review, data retention and app-store permissions sign-off.
- Native development builds for camera and location permission testing.

## Phase C — Payments (future, separately approved)

No payment code should be added until this phase is separately scoped, reviewed and approved.

- Razorpay integration and webhook verification.
- Append-only financial ledger with platform fee.
- Worker payout and withdrawal flows.
- Refund and dispute handling.
