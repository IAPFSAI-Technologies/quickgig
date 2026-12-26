# QuickGig

Scalable on-demand workforce marketplace for Bengaluru, designed for Android and iOS.

## Applications
- `apps/worker-mobile` — worker app (React Native + Expo)
- `apps/business-mobile` — business app (React Native + Expo)
- `apps/backend` — Hono API on Cloudflare Workers
- `packages/shared` — shared contracts and constants

## Technology baseline
- React Native + Expo + TypeScript
- Hono + Cloudflare Workers
- PostgreSQL + PostGIS (managed PostgreSQL)
- Drizzle ORM + Cloudflare Hyperdrive
- Cloudflare R2, Queues and Durable Objects where required
- FCM/APNs push notifications
- Razorpay server-side payment integration

## Local development
Prerequisites: Node.js 22.13+ and pnpm 10+, plus a Cloudflare account for remote services. Mobile apps are pinned to stable Expo SDK 58 (not the SDK 59 beta).

```bash
pnpm install
pnpm dev:api
```

The API starts locally using Wrangler. See `apps/backend/.env.example` and `docs/DEVELOPMENT.md`.

## Important
No production credentials are committed. Payment, OTP, KYC, database and storage integrations must be configured with real provider credentials and tested before launch. This scaffold is the foundation, not a claim of production readiness.
