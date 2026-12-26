# QuickGig Architecture

## Product topology
Two mobile clients (Worker and Business) communicate with one versioned API. There is no customer-facing web application in the initial product scope.

## Backend boundaries
- Identity & access: OTP challenge, verified phone, sessions, refresh-token rotation, role checks.
- Worker: profile, skills, availability, service areas, verification status.
- Business: organization, business members, KYC status, billing profile.
- Marketplace: job requirements, slots, applications, selection, waitlist and replacement.
- Workforce operations: shift assignment, geofence policy, check-in/out evidence, approval and disputes.
- Money: customer charges, worker payable, platform fee, refunds and payout ledger.
- Communications: push, SMS/email adapters and notification preferences.

## Data principles
- PostgreSQL is the source of truth.
- Use PostGIS for radius and nearby-job queries.
- Store money as integer paise, never floating-point rupees.
- Use database transactions and unique constraints for worker slot allocation and payment idempotency.
- Store timestamps in UTC; render in Asia/Kolkata in the clients.
- Keep an append-only financial ledger; balances are derived from ledger entries.
- R2 stores photos/documents; database stores metadata and object keys only.

## Cloudflare usage
- Workers: stateless HTTP API.
- Hyperdrive: pooled connection path to managed PostgreSQL.
- R2: private object storage with short-lived signed access.
- Queues: retryable notifications and non-critical asynchronous work.
- Durable Objects: only where ordered coordination or live presence is required; not a substitute for PostgreSQL transactions.

## Security baseline
- No secrets in source control or mobile bundles.
- Verify Razorpay webhook signatures server-side.
- Use idempotency keys for payment and payout operations.
- Enforce role and business-tenant authorization on every protected API.
- Minimize location collection; collect shift attendance evidence with explicit permission and retention rules.
- Audit sensitive admin, KYC, attendance and financial actions.
