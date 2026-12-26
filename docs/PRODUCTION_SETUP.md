# QuickGig Production Setup Guide

## Prerequisites
- Node.js 22+
- pnpm 10+
- Cloudflare account
- EAS CLI: `npm install -g eas-cli`
- Wrangler CLI: `npm install -g wrangler`

## 1. PostgreSQL + PostGIS

Recommended providers: **Neon**, **Supabase**, or **Railway**.

### Enable PostGIS
```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

### Run migrations in order
```sh
psql $DATABASE_URL -f apps/backend/drizzle/0001_init.sql
psql $DATABASE_URL -f apps/backend/drizzle/0002_worker_availability.sql
psql $DATABASE_URL -f apps/backend/drizzle/0003_moderation_audit.sql
psql $DATABASE_URL -f apps/backend/drizzle/0004_push_tokens.sql
```

## 2. Cloudflare Hyperdrive

```sh
wrangler hyperdrive create quickgig-hyperdrive --connection-string "postgres://user:pass@host/dbname"
```

Copy the returned Hyperdrive ID and add to `apps/backend/wrangler.toml`:
```toml
[[hyperdrive]]
binding = "HYPERDRIVE"
id = "YOUR_HYPERDRIVE_ID"
```

## 3. R2 Bucket

```sh
wrangler r2 bucket create quickgig-media
```

## 4. Wrangler Secrets

```sh
wrangler secret put JWT_SECRET          # openssl rand -hex 32
wrangler secret put OTP_HMAC_SECRET     # openssl rand -hex 32
wrangler secret put SMS_PROVIDER_TOKEN
wrangler secret put EXPO_ACCESS_TOKEN   # optional, from expo.dev account settings
```

## 5. Wrangler Vars

Edit `apps/backend/wrangler.toml`:
```toml
[vars]
APP_ENV = "production"
ALLOWED_ORIGINS = "https://your-worker-app-domain.com,https://your-business-app-domain.com"
SMS_PROVIDER_URL = "https://your-sms-provider-endpoint.com"
```

## 6. Deploy API

```sh
pnpm --filter @quickgig/backend deploy
```

## 7. EAS Build

```sh
# Android
eas build --platform android --profile production

# iOS
eas build --platform ios --profile production
```

## 8. EAS Submit

```sh
eas submit --platform android --profile production
eas submit --platform ios --profile production
```

## Environment Variable Checklist

| Variable | Required | Notes |
|---|---|---|
| `HYPERDRIVE_ID` | Yes | Cloudflare Hyperdrive binding ID |
| `JWT_SECRET` | Yes | Min 32 random bytes |
| `OTP_HMAC_SECRET` | Yes | Min 32 random bytes |
| `SMS_PROVIDER_URL` | Yes | Approved Indian SMS provider |
| `SMS_PROVIDER_TOKEN` | Yes | SMS provider API token |
| `EXPO_ACCESS_TOKEN` | No | Needed for authenticated Expo Push API calls |
| `APP_ENV` | Yes | Set to `production` |
| `ALLOWED_ORIGINS` | Yes | Comma-separated allowed CORS origins |

## Pre-launch Checklist

- [ ] All migrations run successfully on production DB
- [ ] `pnpm --filter @quickgig/backend test` passes (34+ tests)
- [ ] Hyperdrive connection string verified
- [ ] R2 bucket `quickgig-media` created
- [ ] All Wrangler secrets set
- [ ] OTP SMS delivery tested end-to-end
- [ ] Worker app build tested on physical device
- [ ] Business app build tested on physical device
- [ ] Admin dashboard connected to production API
- [ ] Push notifications tested (register token → trigger notification → receive)

## Post-launch Monitoring

- Monitor Cloudflare Workers analytics dashboard for error rates and CPU time
- Watch for Expo push notification ticket errors in Worker logs (`wrangler tail`)
- Set up Cloudflare Alerts for 5xx spike thresholds
- Check `audit_logs` table for unusual account deletion or moderation activity
