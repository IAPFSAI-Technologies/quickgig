# Development guide

## First setup
1. Install Node.js LTS and pnpm.
2. Run `pnpm install` at the repository root.
3. Run `pnpm dev:api` to start the Hono API with Wrangler.
4. In another terminal, run `pnpm --filter @quickgig/worker-mobile start` or `pnpm --filter @quickgig/business-mobile start`.

## Required external setup before integration
- Cloudflare account and Workers project.
- Managed PostgreSQL database with PostGIS enabled.
- Hyperdrive configuration and binding.
- R2 bucket and access policy.
- Queue and consumer configuration for asynchronous work.
- FCM/APNs credentials.
- Razorpay merchant account and webhook secret.
- OTP/SMS provider and approved sender/template setup for India.

## Release gates
- Database migrations tested against staging and production separately.
- API authorization and tenant isolation tests.
- Concurrency tests for limited job slots.
- Payment webhook signature, replay and idempotency tests.
- Attendance geofence and photo-consent tests.
- Android physical-device tests and iOS TestFlight tests.
- Privacy policy, terms, app permissions and store disclosures reviewed.

The current repository is an initial scaffold. Production integrations and release gates are intentionally not marked complete.
