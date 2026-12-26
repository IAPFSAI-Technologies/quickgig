# QuickGig

Bengaluru-first on-demand workforce marketplace. Workers find short-term gigs; businesses hire, manage attendance and track completed work — all without payment processing in this phase.

## Tech stack

| Layer | Technology |
|---|---|
| API | Hono on Cloudflare Workers |
| Database | PostgreSQL + PostGIS via Cloudflare Hyperdrive |
| ORM | Drizzle ORM |
| Media | Cloudflare R2 (private, signed URLs) |
| Auth | Phone OTP + JWT, role-scoped |
| Worker app | Expo React Native (iOS + Android) |
| Business app | Expo React Native (iOS + Android) |
| Shared | Zod schemas in `packages/shared` |
| Package manager | pnpm 10 (workspace monorepo) |
| CI | GitHub Actions — typecheck + vitest |

## Workspace

```
apps/worker-mobile     OTP sign-in, job discovery, agreement acceptance,
                       GPS/photo attendance, offline retry, work records
apps/business-mobile   OTP sign-in, dashboard, job posting, applicant
                       management, attendance approval, work records
apps/backend           Hono API, Drizzle migrations, PostGIS geofence,
                       R2 evidence uploads, audit log, admin endpoints
packages/shared        Shared Zod schemas and domain defaults
docs/                  Product scope, API reference, architecture, development guide
```

## Implemented features (payment excluded)

- Phone OTP authentication and role-scoped JWT sessions.
- Worker and business profiles, service areas and availability.
- Job creation with venue coordinates validation, public discovery with keyword/category/multi-area/date filters.
- Versioned agreement acceptance and job applications.
- Applicant review; accepting an applicant atomically creates a shift assignment and enforces headcount.
- GPS + photo attendance check-in/out with PostGIS geofence validation and R2 evidence storage.
- Offline attendance retry: check-in/out attempts queued locally and retried on reconnect.
- Business attendance approval, ratings, completed job workflow.
- Worker reputation tiers: **Bronze** (10 shifts), **Silver** (50 shifts), **Gold** (100 shifts).
- **Verified Work Records module**: worker work history, approved hours, business workforce records and review history — the payment-free value layer.
- In-app notifications, audit logs, reports, moderation and verification APIs.
- Platform admin operations via API (no admin UI in this delivery).

## Payment status

Payment is intentionally deferred. No checkout, Razorpay, wallet, financial ledger, withdrawal or payout workflow exists. Hourly rates are stored and displayed as job information only.

## How to run locally

**Requirements:** Node.js 22.13+, pnpm 10+, PostgreSQL with PostGIS, Cloudflare account.

```bash
# 1. Install dependencies
pnpm install

# 2. Apply database migrations (in order)
#    apps/backend/drizzle/0001_initial.sql
#    apps/backend/drizzle/0002_non_payment_product.sql

# 3. Configure Cloudflare Wrangler (apps/backend/wrangler.toml)
#    HYPERDRIVE binding -> your PostgreSQL database
#    MEDIA_BUCKET binding -> R2 bucket named "quickgig-media"
#    Secrets: JWT_SECRET, OTP_HMAC_SECRET, SMS_PROVIDER_TOKEN
#    Variable: SMS_PROVIDER_URL

# 4. Start the API
pnpm dev:api

# 5. Start a mobile app (set EXPO_PUBLIC_API_URL to the API URL first)
pnpm --filter @quickgig/worker-mobile start
pnpm --filter @quickgig/business-mobile start
```

Use your computer's LAN IP (not `localhost`) for `EXPO_PUBLIC_API_URL` when running on a physical device.

## Development commands

```bash
pnpm typecheck                          # TypeScript check — all 4 packages
pnpm test                               # Backend unit tests (vitest, 34+ assertions)
pnpm --filter @quickgig/backend test    # Backend tests directly
pnpm lint                               # Lint all packages
```

## CI

GitHub Actions runs on every push to `main`/`feature/**` and on PRs to `main`:

1. **typecheck** — `pnpm install --frozen-lockfile` + `pnpm typecheck`
2. **test** — runs after typecheck; `pnpm --filter @quickgig/backend test`

## Before production

- Run both migrations on a provisioned PostgreSQL/PostGIS database.
- Configure Hyperdrive, R2 and SMS provider credentials.
- Provision a platform-admin account directly in the database (OTP registration does not allow admin self-registration).
- End-to-end testing: tenant isolation, headcount concurrency, geofence, photo ownership.
- Android physical-device and iOS TestFlight testing.
- Privacy policy, data retention, legal review and app-store permissions sign-off.

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for a full setup guide, [docs/PRODUCT_SCOPE.md](docs/PRODUCT_SCOPE.md) for feature details, [docs/API.md](docs/API.md) for the API reference, and [docs/ROADMAP.md](docs/ROADMAP.md) for the delivery roadmap.
