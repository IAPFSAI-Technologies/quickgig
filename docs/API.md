# QuickGig API v1 — non-payment product scope

Base URL: `/api`; versioned API: `/api/v1`. Authenticated routes use `Authorization: Bearer <JWT>`.

## Public
- `GET /health`, `GET /v1`, `GET /v1/categories`
- `GET /v1/jobs?city=Bengaluru&category=events&q=crew&areas=Indiranagar,Koramangala&from=2027-01-01&to=2027-01-31`
- `GET /v1/jobs/:id`
- `POST /v1/auth/otp/request` — `{ phone, role: "worker" | "business" }`
- `POST /v1/auth/otp/verify` — `{ phone, code, role }`

## Worker
- `GET/PUT /v1/me/profile` — personal details, skills, languages, availability preference and experience.
- `PUT /v1/me/service-areas` — replace preferred areas.
- `PUT /v1/me/availability` — replace date/time availability slots.
- `POST /v1/jobs/:id/agreement` — record explicit versioned agreement acceptance.
- `POST /v1/jobs/:id/apply` — requires agreement acceptance; duplicate applications return 409.
- `GET /v1/me/applications`
- `GET /v1/me/assignments`
- `POST /v1/assignments/:id/attendance-photo` — authenticated R2 upload; JPG/PNG/WebP, maximum 5 MB.
- `POST /v1/assignments/:id/check-in` and `POST /v1/assignments/:id/check-out` — GPS coordinates, accuracy and uploaded photo key; server checks geofence.
- `GET /v1/me/reviews` — rating, completed shifts and tier progress.
- `GET /v1/me/work-history` — completed shifts with business-approved attendance, verified hours and review history.
- `GET /v1/me/notifications`, `PATCH /v1/me/notifications/:id/read`

## Business
- `GET/PUT /v1/business/profile`
- `GET /v1/business/work-records` — business-scoped completed assignments with approved attendance and verified hours (no payroll or payment data).
- `GET /v1/business/dashboard`
- `GET /v1/business/jobs`
- `POST /v1/jobs` — create a shift with schedule, headcount, venue coordinates, reporting instructions, dress code, meals and transport.
- `GET /v1/business/jobs/:id/applicants` — applicant profile details, scoped to the owning business.
- `PATCH /v1/applications/:id/status` — shortlist, accept or reject; acceptance creates a shift assignment in a capacity-locked transaction.
- `PATCH /v1/business/jobs/:id` — edit or cancel; cancellation notifies assigned workers.
- `GET /v1/business/jobs/:id/shifts`
- `POST /v1/business/assignments/:id/approve-attendance`
- `POST /v1/business/assignments/:id/review` — one review per assignment/reviewer, 1–5 stars.
- `POST /v1/business/jobs/:id/complete` — requires all assigned shifts completed and attendance approved.

## Platform admin
- `GET /v1/admin/overview`
- `GET /v1/admin/businesses`, `PATCH /v1/admin/businesses/:id/verification`
- `GET /v1/admin/workers`, `PATCH /v1/admin/workers/:id/verification`
- `GET /v1/admin/moderation`, `PATCH /v1/admin/moderation/:id`
- `POST /v1/reports` — submit a moderation case.

## Database and Cloudflare bindings
1. Apply migrations in order: `0001_initial.sql`, then `0002_non_payment_product.sql`.
2. Hyperdrive binding: `HYPERDRIVE` (managed PostgreSQL with PostGIS).
3. R2 binding: `MEDIA_BUCKET` with bucket name `quickgig-media`.
4. Worker secrets: `JWT_SECRET`, `OTP_HMAC_SECRET`, `SMS_PROVIDER_TOKEN`.
5. Worker variable: `SMS_PROVIDER_URL`; adapter expects a JSON `{to,message}` request and bearer auth.
6. Set `EXPO_PUBLIC_API_URL` on both mobile apps to a reachable API URL.

## Payment scope intentionally deferred
No payment collection, Razorpay integration, financial ledger, worker wallet, payout or withdrawal endpoints are included in this delivery. Hourly rate remains job information only. The current replacement for a payment module is **Verified Work Records**: completed shifts, approved attendance, verified hours, worker reputation and business-side workforce records. It does not calculate wages, create payable balances, accept money, or mark payments as settled.
