# QuickGig API v1
Base path: /api/v1. JSON success uses data; failures use error.code and error.message.

Public routes:
- GET /api/health
- GET /api/v1
- GET /api/v1/categories
- GET /api/v1/jobs?city=Bengaluru&category=events
- GET /api/v1/jobs/:id
- POST /api/v1/auth/otp/request with phone and role (worker or business)
- POST /api/v1/auth/otp/verify with phone, six-digit code and role

Bearer-token routes:
- POST /api/v1/jobs (business role; businessName, title, description, category, city, locationText, startsAt, endsAt, workersNeeded, hourlyRatePaise)
- POST /api/v1/jobs/:id/apply (worker role)
- GET /api/v1/me/applications (worker role)
- GET /api/v1/business/jobs (business role)
- PATCH /api/v1/applications/:id/status (business role; shortlisted, accepted, rejected)

Infrastructure:
- PostgreSQL with PostGIS; apply apps/backend/drizzle/0001_initial.sql.
- Configure Cloudflare Hyperdrive binding HYPERDRIVE.
- Set Worker secrets JWT_SECRET, OTP_HMAC_SECRET and SMS_PROVIDER_TOKEN.
- Set Worker variable SMS_PROVIDER_URL. Provider endpoint must accept JSON {to,message} and bearer authentication.
- OTP is fail-closed: it does not return a test code when SMS configuration is missing.
