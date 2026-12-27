# QuickGig
### On-Demand Workforce Marketplace
**Product developed and owned by IAPFSAI Technologies Private Limited**

QuickGig is a Bengaluru-first on-demand workforce marketplace that connects businesses with workers for short-term, shift-based work. The platform provides separate mobile experiences for workers and businesses, supported by a centralized API and location-aware attendance verification.

QuickGig is designed to manage the complete non-payment work lifecycle: discover opportunities, publish jobs, review applicants, assign shifts, verify attendance, approve working hours and maintain trusted work records.

---

## Product ownership and intellectual property

**QuickGig is a product of IAPFSAI Technologies Private Limited.**

© 2026 IAPFSAI Technologies Private Limited. All rights reserved.

The QuickGig name, product concept, platform architecture, application source code, backend services, database structures, APIs, user interface designs, workflows, technical documentation and related project materials are proprietary intellectual property of IAPFSAI Technologies Private Limited, except for third-party components that remain subject to their respective licences.

No ownership, assignment, resale, redistribution, sublicensing or other intellectual-property rights are transferred to a client or third party by access to, review of, or use of this repository or product. Any client-specific licence, deployment, access or usage rights must be expressly agreed in a separate written agreement signed by IAPFSAI Technologies Private Limited.

Third-party frameworks, libraries and services are the property of their respective owners and are used under their applicable terms and licences.

---

## 1. Product overview

QuickGig consists of two mobile applications and a shared backend platform.

| Application / Service | Purpose |
|---|---|
| QuickGig Worker | Workers discover jobs, apply, manage assigned shifts and record attendance. |
| QuickGig Business | Businesses publish jobs, review applicants, manage shifts and approve attendance. |
| QuickGig API | Handles authentication, marketplace workflows, attendance verification, records and platform operations. |
| Database | Stores user, business, job, application, assignment, attendance and work-record data. |
| Media storage | Stores private attendance evidence photographs. |

### Worker application

- Phone-number OTP sign-in and secure session storage.
- Worker profile with name, headline, skills, languages, experience and city.
- Multiple preferred service areas and availability preferences.
- Job discovery by keyword, category, area and date range.
- Job details including venue, schedule, duties, reporting instructions, dress code, meals, transport and displayed hourly rate.
- Versioned worker agreement acceptance before applying.
- Job application and application-status tracking.
- Assigned and upcoming shift visibility.
- GPS- and photo-supported check-in and check-out.
- Offline attendance retry for queued attendance submissions when connectivity returns.
- Completed work history, approved hours, ratings and reputation progress.
- In-app notifications and supported push notifications.

### Business application

- Phone-number OTP sign-in and business profile.
- Dashboard for active jobs, pending applicants, confirmed workers and completed jobs.
- Job creation with schedule, headcount, venue address and coordinates, hourly rate and shift instructions.
- Job listing management, editing and cancellation.
- Applicant review and worker profile summaries.
- Shortlist, accept and reject workflows.
- Capacity-safe worker assignment to prevent accepting more workers than the job requires.
- Shift and attendance monitoring.
- Attendance evidence review and approval of working hours.
- Worker ratings and reviews after eligible completed work.
- Business-side verified workforce records.

### Platform administration

The backend includes role-restricted platform administration APIs for:
- Platform overview and operational counts.
- Worker verification.
- Business verification.
- Moderation case review and resolution.
- Report submission and audit logging.

A separate visual admin web application is not included in the current delivery.

---

## 2. Verified Work Records

Verified Work Records is the core value layer in the current delivery phase. It provides a reliable record of work performed without introducing payment processing.

**Worker records include:**
- Completed shifts.
- Business-approved attendance.
- Verified working hours.
- Business ratings and review history.
- Reputation tier progress.

**Business records include:**
- Completed workforce assignments.
- Worker-wise attendance records.
- Approved working hours.
- Job completion history.

**Reputation tiers**

| Tier | Completed shifts |
|---|---:|
| Bronze | 10 |
| Silver | 50 |
| Gold | 100 |

Verified Work Records are operational records. They do not represent a wallet, payable balance, wage settlement or proof that money has been transferred.

---

## 3. Attendance verification and trust controls

Attendance is designed to be verified against the assigned shift and its venue.

1. A worker must have an accepted assignment.
2. The worker uploads an attendance evidence photo.
3. The application submits GPS coordinates and reported location accuracy.
4. The backend validates the shift window and checks the venue geofence using PostGIS.
5. Check-out requires a prior check-in and a separate departure evidence photo.
6. The backend records timestamps; working duration is not trusted from client-side calculations.
7. The business reviews and approves attendance.
8. Work can be marked complete only after assigned shifts are completed and attendance is approved.

Additional safeguards include:
- Role-based access to worker and business functions.
- Business ownership checks for jobs, applicants, assignments and evidence.
- Private attendance evidence storage.
- Server-side validation of uploaded evidence ownership.
- Capacity-safe assignment transactions.
- Audit records for important platform operations.
- Foreground location use for attendance actions; continuous worker tracking is not part of the current product scope.

---

## 4. Technology architecture

| Layer | Technology |
|---|---|
| Mobile applications | Expo, React Native, Expo Router |
| Application language | TypeScript |
| API framework | Hono |
| API hosting | Cloudflare Workers |
| Database | PostgreSQL |
| Geospatial operations | PostGIS |
| Database connectivity | Cloudflare Hyperdrive |
| ORM | Drizzle ORM |
| Media storage | Cloudflare R2 |
| Authentication | Phone OTP and role-scoped JWT |
| Secure mobile token storage | Expo SecureStore |
| Push notification delivery | Expo Push Notification service |
| Shared validation | Zod |
| Monorepo package manager | pnpm |
| Automated checks | GitHub Actions, TypeScript typecheck and Vitest |

### High-level architecture

```text
QuickGig Worker App       QuickGig Business App
        |                          |
        +------------+-------------+
                     |
               HTTPS API
                     |
             Cloudflare Workers
                (Hono API)
                     |
             Cloudflare Hyperdrive
                     |
           PostgreSQL + PostGIS
                     |
          Cloudflare R2 (private media)

Mobile push registration and event delivery
                     |
              Expo Push Service
```

PostgreSQL is the system of record. PostGIS supports venue-distance and attendance-geofence validation. Cloudflare R2 stores attendance photographs separately from relational data.

The database provider can be any production PostgreSQL service that supports the required PostGIS extension and connection requirements. Neon and Supabase are possible managed PostgreSQL options; the final provider and region should be selected according to the client's operating region, latency, backup, availability and cost requirements.

---

## 5. Repository structure

```text
quickgig/
├── apps/
│   ├── worker-mobile/       Worker iOS and Android application
│   ├── business-mobile/     Business iOS and Android application
│   └── backend/             Hono API and database migrations
├── packages/
│   └── shared/              Shared schemas and domain rules
├── .github/
│   └── workflows/           Continuous integration workflow
├── package.json
├── pnpm-workspace.yaml
└── README.md                Product, technical and setup reference
```

---

## 6. API capabilities

The API is served under `/api`; versioned product endpoints use `/api/v1`. Authenticated requests use a role-scoped bearer JWT.

### Public and authentication
- Health and API status.
- Job categories and public job discovery.
- Job detail retrieval.
- OTP request and verification for worker and business accounts.

### Worker endpoints
- Worker profile retrieval and update.
- Service-area and availability management.
- Agreement acceptance and job application.
- Application and assignment history.
- Attendance evidence upload.
- Shift check-in and check-out.
- Reviews, reputation and work history.
- In-app notification retrieval and read status.
- Push-token registration and deregistration.
- Account deletion request.

### Business endpoints
- Business profile retrieval and update.
- Business dashboard and job management.
- Job creation, editing and cancellation.
- Applicant listing and application status management.
- Shift and attendance retrieval.
- Attendance evidence access for the owning business.
- Attendance approval and worker review.
- Job completion.
- Verified business workforce records.

### Platform administration endpoints
- Platform overview.
- Worker and business verification.
- Moderation case listing and status updates.
- Report submission.

All protected endpoints enforce authentication and role or ownership checks appropriate to the operation.

---

## 7. Push notifications

Both mobile applications include push-token registration and deregistration. The backend sends supported event notifications through the Expo Push API.

Implemented notification events include:
- Worker check-in notification to the relevant business.
- Worker check-out notification to the relevant business.
- Attendance approval notification to the relevant worker.
- Supported application and job-status workflow notifications.
- Shift cancellation notification to assigned workers.

Push delivery requires a valid EAS project configuration, device notification permission, registered device tokens and production environment configuration. Notification delivery also depends on the Expo service and device operating-system settings.

---

## 8. Payment scope — explicitly excluded

Payment processing is intentionally deferred to a separate future phase.

The current product does **not** include:
- Payment gateway or checkout.
- Razorpay or other payment-provider integration.
- Worker wallet or earnings balance.
- Financial ledger or payable balance.
- Withdrawals, payouts or money transfers.
- Refunds or payment settlement.
- Payment invoices or payroll processing.

Hourly rates are stored and displayed as job information only. Verified Work Records provide the current phase's work-verification value without collecting, holding, calculating or transferring money.

Any future payment capability must be scoped, designed, secured and approved as a separate module.

---

## 9. Local development setup

### Requirements

- Node.js 22.13 or later.
- pnpm 10.
- A PostgreSQL database with PostGIS enabled.
- Cloudflare account and Wrangler CLI for backend development/deployment.
- Expo account and EAS CLI for managed mobile builds.

### Install dependencies

```bash
pnpm install
```

### Configure the database

Create a PostgreSQL database and enable PostGIS:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

Run the migrations in the exact order shown below:

```bash
psql "$DATABASE_URL" -f apps/backend/drizzle/0001_initial.sql
psql "$DATABASE_URL" -f apps/backend/drizzle/0002_non_payment_product.sql
psql "$DATABASE_URL" -f apps/backend/drizzle/0003_fix_rate_floor.sql
psql "$DATABASE_URL" -f apps/backend/drizzle/0004_push_tokens.sql
```

Do not skip or reorder migrations. Apply them to the intended database environment and verify successful completion before deploying the API.

### Configure Cloudflare

Create the R2 bucket:

```bash
wrangler r2 bucket create quickgig-media
```

Create a Hyperdrive configuration using the production PostgreSQL connection string:

```bash
wrangler hyperdrive create quickgig-hyperdrive --connection-string "$DATABASE_URL"
```

Add the generated Hyperdrive ID to the backend Wrangler configuration using the `HYPERDRIVE` binding. Configure the R2 bucket using the `MEDIA_BUCKET` binding.

### Configure backend secrets

Generate strong, unique secrets. Never commit production secrets to source control.

```bash
openssl rand -hex 32
wrangler secret put JWT_SECRET
wrangler secret put OTP_HMAC_SECRET
wrangler secret put SMS_PROVIDER_TOKEN
wrangler secret put EXPO_ACCESS_TOKEN
```

Configure the following runtime variables in the Cloudflare Worker environment:

| Variable / binding | Purpose |
|---|---|
| `HYPERDRIVE` | PostgreSQL connection through Cloudflare Hyperdrive |
| `MEDIA_BUCKET` | Private R2 bucket binding |
| `JWT_SECRET` | Signs and verifies application sessions |
| `OTP_HMAC_SECRET` | Protects OTP challenge verification |
| `SMS_PROVIDER_URL` | Approved SMS provider API endpoint |
| `SMS_PROVIDER_TOKEN` | SMS provider credential |
| `EXPO_ACCESS_TOKEN` | Optional authenticated Expo Push API access |
| `APP_ENV` | Set to `production` in production |
| `ALLOWED_ORIGINS` | Explicit comma-separated allowed origins |

The SMS integration requires a compatible provider endpoint, valid credentials and applicable Indian sender-ID/template approvals. OTP delivery must be tested end-to-end before launch.

### Configure mobile applications

Each mobile application needs an API URL and EAS project ID.

Example environment variables:

```bash
EXPO_PUBLIC_API_URL=https://YOUR_API_HOST/api
EXPO_PUBLIC_EAS_PROJECT_ID=YOUR_EAS_PROJECT_ID
```

The EAS project ID must also replace the `REPLACE_WITH_PROJECT_ID` placeholder in the `updates.url` field of both mobile app configurations.

### Run the API

```bash
pnpm dev:api
```

### Run the Worker app

```bash
pnpm --filter @quickgig/worker-mobile start
```

### Run the Business app

```bash
pnpm --filter @quickgig/business-mobile start
```

For physical-device development, configure `EXPO_PUBLIC_API_URL` with an API address reachable from the device. Do not use `localhost` unless the API is running on that same device.

---

## 10. Build and deployment

### Backend deployment

After provisioning the database, applying migrations and configuring Cloudflare bindings and secrets:

```bash
pnpm --filter @quickgig/backend deploy
```

The production API URL must then be configured in both mobile application environments.

### EAS project setup

```bash
npm install --global eas-cli
eas login
eas init
```

Use the generated EAS project ID in both mobile app configurations and production environment variables.

### Android build

```bash
eas build --platform android --profile production
```

### iOS build

```bash
eas build --platform ios --profile production
```

An Apple Developer account and App Store Connect access are required for iOS distribution. Google Play Console access is required for Android store distribution. Builds, signing, store metadata, privacy declarations and review approval are separate release activities.

---

## 11. Quality assurance and CI

The repository includes automated checks through GitHub Actions.

| Check | Purpose |
|---|---|
| TypeScript typecheck | Validates types across workspace packages. |
| Backend tests | Runs Vitest tests for backend business rules and utilities. |
| Migration check | Confirms the required SQL migration files exist and obsolete filenames are absent. |

Run checks locally:

```bash
pnpm typecheck
pnpm test
```

The repository's CI checks do not replace production database migration verification, real SMS testing, push delivery testing, physical-device testing or App Store / Google Play review.

---

## 12. Production launch checklist

The following activities must be completed in the target production environment before public release.

### Infrastructure and backend
- [ ] Select and provision production PostgreSQL with PostGIS.
- [ ] Select a region appropriate for the target users and verify database latency.
- [ ] Apply all four migrations in order and verify the schema.
- [ ] Configure Cloudflare Hyperdrive and verify connectivity.
- [ ] Create and configure the private R2 bucket.
- [ ] Configure production secrets and environment variables.
- [ ] Configure and test the approved SMS provider.
- [ ] Provision the initial platform administrator securely.
- [ ] Deploy the API and verify health and authenticated workflows.

### Mobile applications
- [ ] Configure the EAS project ID for both apps.
- [ ] Configure production API URL for both apps.
- [ ] Create Android and iOS production builds.
- [ ] Test OTP sign-in on physical devices.
- [ ] Test job discovery, job publishing and application workflows.
- [ ] Test GPS permissions, geofence validation and attendance photos.
- [ ] Test offline attendance retry and recovery.
- [ ] Test push-token registration and notification delivery on physical devices.
- [ ] Test account deletion flow and expected data handling.

### Legal, privacy and store readiness
- [ ] Approve and publish the product Privacy Policy.
- [ ] Publish applicable Terms of Use and worker/business agreements.
- [ ] Document personal-data collection, purpose, retention and deletion.
- [ ] Complete Google Play Data Safety and account-deletion declarations.
- [ ] Complete Apple privacy details and App Review requirements.
- [ ] Prepare store descriptions, screenshots, support contact and review credentials.
- [ ] Complete internal testing / TestFlight and store review.

A successful source-code build or CI run alone does not mean the product has been approved by either app store or is ready for public launch.

---

## 13. Operational responsibilities

Production operation requires active management of:
- Cloudflare Worker availability, error rates and resource consumption.
- PostgreSQL capacity, backups, restore procedures and access controls.
- R2 storage use and retention of attendance evidence.
- SMS delivery, OTP abuse prevention and provider availability.
- Expo push delivery errors and invalid device tokens.
- Audit logs, moderation reports and account-verification operations.
- Incident response, security updates and release management.

Production credentials, signing keys, database connection strings and user personal data must not be committed to this repository.

---

## 14. Project delivery boundary

The current QuickGig delivery covers the Worker and Business mobile applications, shared backend APIs, PostgreSQL/PostGIS data model, Cloudflare integration points, attendance evidence workflows, Verified Work Records, notifications and platform administration APIs described above.

The following are not represented as already completed production services: live production infrastructure provisioning, production database migration execution, production SMS credentials and approval, final EAS project initialization, store submission and store approval, and a separate admin web dashboard.

Any additional scope, including payments, payroll, wallet, finance, a visual admin portal, advanced analytics or new integrations, requires separate review and written scope approval.

---

## Contact and ownership

**IAPFSAI Technologies Private Limited**  
Product: QuickGig  
Repository: `mrchandrayee/quickgig`

For project licensing, commercial deployment, technical support, partnership or intellectual-property enquiries, contact IAPFSAI Technologies Private Limited through its authorized business communication channels.

**© 2026 IAPFSAI Technologies Private Limited. All rights reserved.**
