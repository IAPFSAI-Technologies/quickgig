# QuickGig Admin Dashboard

Vanilla HTML single-file admin dashboard. No build step required.

## Setup

Open `index.html` directly in a browser, or serve with:
```
npx serve apps/admin-web
```

## Usage

1. Enter the API URL (e.g. `https://your-worker.workers.dev/api` for production or `http://localhost:8787/api` for local dev)
2. Paste a `platform_admin` JWT token
3. Click **Connect**

## Getting a platform_admin JWT

### Option A — Direct DB insert
Insert a user with `role = 'platform_admin'` into the `users` table, then call `POST /api/v1/auth/verify-otp` with that phone number to get a JWT.

### Option B — Wrangler D1 (if using D1)
```sh
wrangler d1 execute quickgig-db --command "INSERT INTO users (phone, role, full_name) VALUES ('+919999999999', 'platform_admin', 'Admin')"
```

### Option C — Neon/Supabase SQL editor
```sql
INSERT INTO users (phone, role, full_name) VALUES ('+919999999999', 'platform_admin', 'Admin');
```
Then OTP-verify that phone via the app or API.

## Pointing at production
Change the API URL input to your production Workers URL, e.g.:
`https://quickgig-api.your-subdomain.workers.dev/api`
