# QuickGig
An on-demand workforce marketplace for Bengaluru, with separate Worker and Business mobile apps and a versioned API.

## Workspace
- apps/worker-mobile — worker discovery, OTP sign-in, applications and profile entry points.
- apps/business-mobile — business dashboard, job publishing, listings and account access.
- apps/backend — Hono API on Cloudflare Workers, PostgreSQL via Hyperdrive, Drizzle ORM.
- packages/shared — shared domain schemas and defaults.
- docs/ — architecture, development and API references.

## Local setup
Requirements: Node.js 22+, pnpm 10+, PostgreSQL with PostGIS.
1. Install dependencies: pnpm install
2. Create a local database named quickgig and apply apps/backend/drizzle/0001_initial.sql.
3. Configure a Cloudflare Hyperdrive binding named HYPERDRIVE for local Worker development.
4. Copy apps/backend/.env.example to your local secret manager / Wrangler vars. Never commit real secrets.
5. Configure JWT_SECRET, OTP_HMAC_SECRET, SMS_PROVIDER_URL and SMS_PROVIDER_TOKEN. OTP is disabled until a real SMS provider is configured.
6. Start the API: pnpm dev:api
7. Start a mobile client: pnpm --filter @quickgig/worker-mobile start or pnpm --filter @quickgig/business-mobile start. Set EXPO_PUBLIC_API_URL to the reachable API URL (use your computer's LAN IP on a physical phone, not localhost).

## API
See docs/API.md. API base path is /api; versioned routes live under /api/v1.

## Important release status
This repository contains the application foundation and initial marketplace workflows. Payment capture/payouts, shift attendance/geofencing, push delivery, KYC verification, production observability, full profile editing UI and app-store release hardening are not yet complete. Do not use for production hiring or payments until those controls and integrations are implemented and tested.


## Product reference
- Full supplied prototype scope: [docs/PRODUCT_SCOPE.md](docs/PRODUCT_SCOPE.md)
- Open-source architecture research and adoption decisions: [docs/REFERENCE_RESEARCH.md](docs/REFERENCE_RESEARCH.md)
