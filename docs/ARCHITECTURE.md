# QuickGig architecture

## Product topology
- Worker mobile app (Expo Router / React Native).
- Business mobile app (Expo Router / React Native).
- Versioned Hono API on Cloudflare Workers.
- PostgreSQL + PostGIS as the source of truth, reached through Cloudflare Hyperdrive.
- Private R2 object storage for attendance evidence.

## Non-payment domain boundaries
- Identity: phone OTP, JWT role checks and persistent client-side secure token storage.
- Worker: profile, skills, languages, experience, availability, preferred service areas, reviews and tier progress.
- Business: organization profile, verification status and job ownership.
- Marketplace: job publishing, discovery filters, versioned agreement consent, applications and capacity-safe assignments.
- Shift operations: assigned shifts, venue geofence, check-in/out evidence, attendance approval, cancellation and completion.
- Trust and safety: reports, moderation cases, KYC/verification decisions, audit logs and in-app notifications.

## Lifecycle rules
- Workers must accept the current agreement version before applying.
- One application per worker/job is enforced by a unique database constraint.
- Business acceptance locks the job row and checks available headcount before creating an assignment.
- Assignment states: assigned → in_progress → completed; cancellation is explicit and audited.
- Attendance requires an assignment, an acceptable GPS accuracy reading, a shift time window, an uploaded evidence photo and server-side PostGIS distance validation.
- Business approval is separate from worker check-out. A job is completed only when every assigned shift is completed and attendance is approved.
- Reviews are unique per assignment/reviewer and can only be created after attendance approval.

## Location and privacy
- No continuous worker tracking is enabled. The app requests foreground location only when the worker explicitly checks in or out.
- Coordinates, accuracy, capture timestamps and private R2 photo object keys are recorded for attendance.
- Businesses can only access applicants, assignments and attendance for their own jobs.
- Applicant phone numbers are not exposed in the applicant list.
- Admin verification/moderation actions are recorded in audit logs.

## Cloudflare services
- Workers: stateless API.
- Hyperdrive: pooled PostgreSQL connection path.
- R2: private attendance photo storage.
- Queues and Durable Objects are not required by the current synchronous MVP; introduce them only for retryable fanout or ordered coordination when needed.

## Explicitly deferred
Payment collection, Razorpay, wallet balances, financial ledger, withdrawals, payouts, refunds and invoices are not implemented in this phase.
