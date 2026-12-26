# QuickGig

Bengaluru-first on-demand workforce marketplace with separate Worker and Business mobile apps and a Hono API.

## Workspace
- `apps/worker-mobile` — OTP sign-in, job discovery, multi-area/date/category filters, agreement acceptance, applications, profile, service areas, availability, assigned shifts, GPS/photo check-in/out, reviews, tier progress and notifications.
- `apps/business-mobile` — OTP sign-in, dashboard, job publishing/edit/cancellation, applicant review and assignment, business profile, attendance approval, worker reviews and job completion.
- `apps/backend` — Hono API on Cloudflare Workers, PostgreSQL via Hyperdrive, Drizzle ORM, PostGIS geofence checks and private R2 evidence uploads.
- `packages/shared` — shared domain schemas and defaults.
- `docs/` — product scope, API, architecture, setup and GitHub reference research.

## Implemented non-payment workflows
- Phone OTP authentication and role-scoped API access.
- Worker and business profiles, worker service areas and availability.
- Job creation, public discovery filters, agreement acceptance and applications.
- Business applicant review; accepting an applicant atomically creates a shift assignment and enforces job headcount.
- Assignment schedule, geofence-based arrival/departure with GPS accuracy and photo evidence.
- Business attendance approval, ratings, completed job workflow, in-app notifications, audit logs and moderation/verification APIs.
- Worker reputation/tier progress based on completed shifts and ratings.
- Verified Work Records (the current non-payment replacement): worker work history, approved hours, business workforce records and review history.

## Payment scope
Payment is intentionally deferred: no checkout, Razorpay, wallet, financial ledger, withdrawal or payout workflow is included. Hourly rates are displayed as job information only.

## Local setup
Requirements: Node.js 22.13+, pnpm 10+, PostgreSQL with PostGIS, and a Cloudflare account for Hyperdrive/R2 integration.

1. Install dependencies: `pnpm install`.
2. Create a database and apply migrations in order:
   - `apps/backend/drizzle/0001_initial.sql`
   - `apps/backend/drizzle/0002_non_payment_product.sql`
3. Configure Hyperdrive binding `HYPERDRIVE` for PostgreSQL.
4. Create an R2 bucket named `quickgig-media`; Wrangler binds it as `MEDIA_BUCKET`.
5. Configure Worker secrets `JWT_SECRET`, `OTP_HMAC_SECRET`, `SMS_PROVIDER_TOKEN`, and variable `SMS_PROVIDER_URL`. The SMS adapter expects JSON `{to,message}` and bearer auth. OTP fails closed until configured.
6. Start the API: `pnpm dev:api`.
7. Start either mobile app with its workspace start script. Set `EXPO_PUBLIC_API_URL` to the API's reachable URL; use your computer's LAN IP for a physical device rather than `localhost`.

## Verification and release status
GitHub Actions workspace typecheck passed. The migrations have not yet been run against a provisioned PostgreSQL/PostGIS database, and end-to-end flows have not yet been tested with real Hyperdrive, R2, SMS credentials or physical Android/iOS devices. External Hyperdrive, R2 bucket, SMS credentials, platform-admin seed account, privacy/legal review and native development builds are required before a production release. Background location is deliberately not enabled; attendance requests location only during explicit shift check-in/out.

See [API reference](docs/API.md), [development setup](docs/DEVELOPMENT.md), [product scope](docs/PRODUCT_SCOPE.md) and [reference research](docs/REFERENCE_RESEARCH.md).
