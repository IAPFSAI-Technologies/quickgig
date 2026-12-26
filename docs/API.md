# QuickGig API v1 — non-payment product scope

Base URL: `/api`; versioned API: `/api/v1`. Authenticated routes use `Authorization: Bearer <JWT>`.

## Public
- `GET /health`, `GET /v1`, `GET /v1/categories`
- `GET /v1/jobs?city=Bengaluru&category=events&q=crew&areas=Indiranagar,Koramangala&from=2027-01-01&to=2027-01-31` — `areas` is a comma-separated multi-area filter (maximum 10 areas), matched case-insensitively against each job's venue location text alongside the worker's multi-area browsing.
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
- `POST /v1/assignments/:id/check-in` and `POST /v1/assignments/:id/check-out` — GPS coordinates, accuracy and uploaded photo key. Check-in requires an accepted assignment (`assigned` or `confirmed`), a valid shift window, GPS accuracy of at most 100 m and the server-side PostGIS geofence. Outcomes are evaluated in a fixed order and carry specific codes: 409 `OUTSIDE_SHIFT_WINDOW` (more than 3 hours before start or after shift end), 409 `JOB_GEOFENCE_UNAVAILABLE` (the job has no PostGIS venue location, so no geofence can be evaluated — legacy rows published without coordinates; the business must repair the venue via `PATCH /v1/business/jobs/:id`), 422 `GPS_ACCURACY_LOW` (reported accuracy above 100 m), 422 `OUTSIDE_GEOFENCE` (outside the job's attendance radius). 409 `ALREADY_CHECKED_IN` / `ALREADY_CHECKED_OUT` and `CHECK_IN_REQUIRED` (check-out before check-in) keep their existing meanings; departure photo evidence is validated for key ownership (`INVALID_EVIDENCE` otherwise). Durations are computed from server-recorded timestamps, never client arithmetic.
- `GET /v1/me/reviews` — rating, completed shifts and tier progress.
- `GET /v1/me/work-history` — completed shifts with business-approved attendance, verified hours and review history.
- `GET /v1/me/notifications`, `PATCH /v1/me/notifications/:id/read` — in-app notification feed only; push delivery is not part of this delivery and no push stub exists (a future, credentials-gated phase).

## Business
- `GET/PUT /v1/business/profile`
- `GET /v1/business/work-records` — business-scoped completed assignments with approved attendance and verified hours (no payroll or payment data).
- `GET /v1/business/dashboard`
- `GET /v1/business/jobs`
- `POST /v1/jobs` — create a shift with schedule, headcount, venue coordinates, reporting instructions, dress code, meals and transport. Venue `latitude`/`longitude` are mandatory: blank, non-numeric or out-of-range values return 400 `JOB_COORDINATES_REQUIRED` ("Venue latitude and longitude are required so workers can verify attendance at the venue"); numeric strings are accepted. `hourlyRatePaise` must be an integer between 11,000 (₹110/hour — minimum worker pay plus platform fee) and 10,000,000 paise; values outside that range return 400 `JOB_RATE_TOO_LOW`. Publishing is fail-closed on the geofence: the job row and its PostGIS `location` point are written in one transaction, `location IS NOT NULL` is verified inside it, and a location that cannot be saved rolls the whole transaction back with 409 `JOB_GEOFENCE_UNAVAILABLE` ("The venue location could not be saved; the job was not published") — no half-geofenced job row is ever published, so worker attendance can always be geofence-checked.
- `GET /v1/business/jobs/:id/applicants` — applicant profile details, scoped to the owning business.
- `PATCH /v1/applications/:id/status` — shortlist, accept or reject; acceptance creates a shift assignment in a capacity-locked transaction.
- `PATCH /v1/business/jobs/:id` — edit or cancel; cancellation notifies assigned workers. Optional `city`, `locationText`, `latitude` and `longitude` fields let the business repair or move a venue; coordinates must be supplied together and follow the same numeric validation as creation, and the PostGIS geography update is verified inside the same transaction as the field update (a location that cannot be saved rolls the update back with 409 `JOB_GEOFENCE_UNAVAILABLE`).
- `GET /v1/business/jobs/:id/shifts`
- `POST /v1/business/assignments/:id/approve-attendance` — `approvedMinutes` is optional: when omitted, the server computes verified minutes from its own recorded check-in/check-out timestamps (clamped to 1–1440 minutes); an explicit value keeps the same 1–1440 bounds. Verified hours never depend on client arithmetic.
- `GET /v1/business/assignments/:id/evidence/:kind` — stream an attendance arrival/departure photo to the owning business only (`kind` is `arrival` or `departure`; anything else is 400 `VALIDATION_ERROR`). Ownership is enforced by joining the assignment to its job and business (`owner_user_id`), so a business can only read its own evidence. Returns the stored content type with `cache-control: private, no-store`, 404 `EVIDENCE_NOT_FOUND` when no photo was uploaded for that leg, and fail-closed 503 `MEDIA_NOT_CONFIGURED` / `DATABASE_NOT_CONFIGURED` when bindings are absent. No presigned URL or object key leaves the API.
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
