# QuickGig development and deployment guide

## Monorepo structure

```
quickgig/
├── apps/
│   ├── backend/          # Hono API — Cloudflare Workers + Hyperdrive + R2
│   ├── worker-mobile/    # Expo React Native — worker-facing app
│   └── business-mobile/  # Expo React Native — business-facing app
├── packages/
│   └── shared/           # Shared Zod schemas and domain defaults
├── docs/                 # Reference, scope, API and architecture docs
├── package.json          # Root workspace scripts
└── pnpm-workspace.yaml
```

Package manager: **pnpm 10+**. All commands below are run from the repo root unless noted.

## Prerequisites
- Node.js 22.13+ and pnpm 10+.
- PostgreSQL with PostGIS extension.
- Cloudflare Workers account with Hyperdrive and R2.
- An India-approved SMS provider with an approved sender ID and message template.

## Install dependencies

```bash
pnpm install
```

## Useful workspace commands

| Command | What it does |
|---|---|
| `pnpm typecheck` | TypeScript check across all 4 packages |
| `pnpm test` | Run backend unit tests (vitest) |
| `pnpm --filter @quickgig/backend test` | Backend tests directly |
| `pnpm dev:api` | Start the Hono API locally via Wrangler |
| `pnpm --filter @quickgig/worker-mobile start` | Start worker Expo app |
| `pnpm --filter @quickgig/business-mobile start` | Start business Expo app |
| `pnpm lint` | Lint all packages |

## Database
Create the QuickGig database, then apply SQL migrations in order:
1. `apps/backend/drizzle/0001_initial.sql`
2. `apps/backend/drizzle/0002_non_payment_product.sql`

Do not apply the second migration before the first. Test migrations against a disposable database before staging or production.

## Cloudflare Worker
- Hyperdrive binding name: `HYPERDRIVE`, pointing to the managed PostgreSQL database.
- R2 bucket: create `quickgig-media`; binding name is `MEDIA_BUCKET`.
- Worker secrets: `JWT_SECRET`, `OTP_HMAC_SECRET`, `SMS_PROVIDER_TOKEN`.
- Worker variable: `SMS_PROVIDER_URL`. The configured endpoint must accept a JSON body `{ "to": "+91...", "message": "..." }` and bearer authorization.
- Set `APP_ENV=production` and explicit `ALLOWED_ORIGINS` for production. Never commit secrets or expose them in Expo public environment variables.

## Mobile apps
After `pnpm install`:
- Worker: `pnpm --filter @quickgig/worker-mobile start`
- Business: `pnpm --filter @quickgig/business-mobile start`

Set `EXPO_PUBLIC_API_URL` to the deployed API or your computer's LAN IP for a physical device. Worker attendance uses foreground location and camera/photo picker. Native development builds are required to test camera/location behavior accurately; Expo Go is not a substitute for a release build.

## CI
GitHub Actions runs two jobs on every push to `main` or a `feature/**` branch and on every pull request to `main`:
1. **typecheck** — `pnpm install --frozen-lockfile` then `pnpm typecheck` across all packages.
2. **test** — runs after typecheck; executes `pnpm --filter @quickgig/backend test` (vitest, 34+ assertions).

Both jobs must pass before merging.

## Worker reputation tiers
Tier thresholds are based on completed and approved shifts:

| Tier | Completed shifts required |
|---|---|
| Bronze | 10 |
| Silver | 50 |
| Gold | 100 |

## Verification gates still required before production
- Run both SQL migrations on a clean PostgreSQL/PostGIS database.
- Test OTP request/expiry/replay/rate limiting with the real SMS provider.
- Test business tenant isolation and role authorization.
- Test job headcount concurrency with simultaneous applicant acceptance.
- Test geofence boundary, GPS accuracy rejection, photo upload ownership and check-in/check-out transitions.
- Test cancellation notifications, attendance approval, job completion and review uniqueness.
- Android physical-device and iOS TestFlight testing, privacy disclosures, terms, retention and app-store permissions review.

## Offline attendance retry
Offline attendance retry is implemented client-side in the worker mobile app: failed check-in/out attempts are queued locally and retried when connectivity is restored. Verification against unreliable network conditions on a physical device remains a release-time gate.

## Admin access
Platform admin operations are exposed exclusively via the backend API — there is no admin UI in this delivery. A platform-admin user must be provisioned directly in the database by an authorized operator; public OTP registration intentionally does not allow platform-admin role selection.

## Payment excluded
Razorpay, checkout, financial ledger, worker wallet, withdrawals and payouts are out of scope for this phase. Do not enable or market payment functionality.
