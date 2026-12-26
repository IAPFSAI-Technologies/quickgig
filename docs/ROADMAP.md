# QuickGig delivery roadmap

## Phase A — Non-payment product implementation (current feature branch)
- Worker and Business mobile flows connected to the versioned API.
- OTP, worker/business profiles, multi-area discovery and availability.
- Job publishing, agreement consent, applications, applicant review and capacity-safe assignments.
- GPS/photo attendance, business approval, completed shifts, ratings and worker tier progress.
- Notifications, reports, moderation and verification APIs.
- Migration, Cloudflare bindings and release documentation.

## Phase B — Verification and integration
- Install dependencies; run typecheck and static checks.
- Run both SQL migrations on clean PostgreSQL/PostGIS.
- Configure Hyperdrive, R2 and approved SMS provider.
- Add automated API, concurrency, tenant-isolation and geofence tests.
- Validate Android and iOS native flows on physical devices.
- Complete privacy, legal, retention and app-store review.

## Deferred phase — Payments (explicitly excluded)
- Razorpay checkout and verified webhooks.
- Append-only financial ledger and platform fee calculation.
- Worker earnings payable, withdrawals and payout reconciliation.
- Refunds and payment dispute operations.

No payment or payout endpoint should be exposed until that phase is separately approved and tested.
