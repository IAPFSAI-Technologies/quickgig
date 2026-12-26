# QuickGig development and deployment guide

## Prerequisites
- Node.js 22.13+ and pnpm 10+.
- PostgreSQL with PostGIS extension.
- Cloudflare Workers, Hyperdrive and R2.
- An India-approved SMS provider with approved sender/template configuration.

## Database
Create the QuickGig database, then apply SQL migrations in order:
1. `apps/backend/drizzle/0001_initial.sql`
2. `apps/backend/drizzle/0002_non_payment_product.sql`

Do not apply the second migration before the first. Test migrations against a disposable database before staging/production.

## Cloudflare Worker
- Hyperdrive binding name: `HYPERDRIVE`, pointing to the managed PostgreSQL database.
- R2 bucket: create `quickgig-media`; binding name is `MEDIA_BUCKET`.
- Worker secrets: `JWT_SECRET`, `OTP_HMAC_SECRET`, `SMS_PROVIDER_TOKEN`.
- Worker variable: `SMS_PROVIDER_URL`. The configured endpoint must accept a JSON body `{ "to": "+91...", "message": "..." }` and bearer authorization.
- Set `APP_ENV=production` and explicit `ALLOWED_ORIGINS` for production. Never commit secrets or expose them in Expo public environment variables.

## Mobile apps
Run `pnpm install`, then:
- Worker: `pnpm --filter @quickgig/worker-mobile start`
- Business: `pnpm --filter @quickgig/business-mobile start`

Set `EXPO_PUBLIC_API_URL` to the deployed API or your computer's LAN IP for a physical device. Worker attendance uses foreground location and camera/photo picker. Native development builds are required to test camera/location behavior accurately; Expo Go is not a substitute for a release build.

## Verification gates still required
- Install dependencies and run workspace typecheck.
- Apply both migrations to a clean PostgreSQL/PostGIS database.
- Test OTP request/expiry/replay/rate limiting with the real SMS provider.
- Test business tenant isolation and role authorization.
- Test job headcount concurrency with simultaneous applicant acceptance.
- Test geofence boundary, GPS accuracy rejection, photo upload ownership and check-in/check-out transitions.
- Test cancellation notifications, attendance approval, job completion and review uniqueness.
- Android physical-device and iOS TestFlight testing, privacy disclosures, terms, retention and app-store permissions review.

## Payment excluded
Razorpay, checkout, financial ledger, worker wallet, withdrawals and payouts are out of scope for this phase. Do not enable or market payment functionality.

## Known operational prerequisites
A platform-admin user must be provisioned securely in the database by an authorized operator; public OTP registration intentionally does not allow platform-admin role selection. The SMS provider, Hyperdrive database and R2 bucket are external dependencies and cannot be provisioned from repository code alone.
