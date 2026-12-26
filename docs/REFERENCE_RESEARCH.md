# QuickGig: Open-source product research

Research date: 26 December 2026.

This is a targeted public GitHub discovery, not an exhaustive census of GitHub. Two searches surfaced 17 candidate repository pages/results relevant to gig marketplaces, shift work, attendance/geofencing, Expo mobile apps and Hono/Cloudflare backends. Seven repositories were inspected in more detail (README + repository metadata). Repository stars are a point-in-time snapshot from the GitHub API.

## Repositories inspected

| Repository | Stars at inspection | License signal | Useful ideas | QuickGig decision |
|---|---:|---|---|---|
| [ATtrack](https://github.com/gujarathisampath/ATtrack) | 1 | Not confirmed in this review | Geofence state machine, GPS anomaly checks, server-side attendance pipeline, PostGIS, role-scoped manager views | Adopt the architecture principles, not its code. Implement explicit check-in/check-out state transitions and server-side distance checks. |
| [WorkLog](https://github.com/MasterYoav/WorkLog) | 1 | MIT stated in README | Worker/employer split, GPS punch records, location accuracy, Haversine validation, offline punch queue, server-side hour totals | Adopt offline-first attendance queue, accuracy metadata and auditable punch events. |
| [DailyGigs](https://github.com/qadomimahmood/DailyGigs) | 0 | MIT stated in README | Gig creation, applications, worker assignment, chat, completion and 5-star reviews | Adopt the full hiring lifecycle and post-completion reviews. Existing QuickGig API currently covers only initial job/application stages. |
| [RozgarHub](https://github.com/0ArpitDhiman/RozgarHub) | 0 | README states MIT | Phone-first onboarding, location-based discovery, work categories, regional language support, worker ratings and employer dashboard | Adopt low-friction phone UX, vernacular-ready design and worker reputation. |
| [Artifex / Cooperative Gig Services](https://github.com/Durai06/cooperative-gig-services) | 0 | MIT | Deterministic matching by skills/radius/workload/schedule, booking state machine, notifications, complaints and reviews | Adopt matching criteria and a controlled job lifecycle; reimplement for QuickGig's own stack. |
| [Hono Backend Starter Kit](https://github.com/michaelshimeles/hono-starter-kit) | 97 | License not confirmed in this review | Hono + Cloudflare Workers + Neon/Postgres + Drizzle + Zod + migrations | This aligns closely with QuickGig's chosen backend. Keep the existing Hono/Postgres/Drizzle direction and add testable migration/deploy practices. |
| [Simple CF Boilerplate](https://github.com/simonbalfe/simple-cf-boilerplate) | 1 | Not confirmed in this review | Cloudflare Worker monorepo, typed API patterns and Better Auth integration | Use as a reference for Cloudflare deployment boundaries; do not introduce a second auth framework without a migration plan. |

## Additional candidates surfaced

- [NjinAttend Mobile](https://github.com/njinlabs/njinattend-mobile) — location attendance and admin/mobile split.
- [GeoAttend](https://github.com/kenta0015/geo-attend) — GPS geofence plus QR fallback, time-window gates and database access controls.
- [Geo-Fencing](https://github.com/VSaini11/Geo-Fencing) — background geofence attendance and daily logs.
- [ZubaleSecureCheckIn](https://github.com/Blackspyda17/ZubaleSecureCheckIn) — photo evidence, GPS/date watermarking and offline check-in sync; validate platform/security claims before adopting.
- [use-geo-sync](https://github.com/prabhattopi/use-geo-sync) — offline-first background location queue and retry sync.
- [React Native Background Geolocation](https://github.com/dc-bgeo/react-native-background-geolocation) — native SQLite queue, retry/backoff and geofence events; early-release platform caveats apply.
- [Attendance App React Native](https://github.com/parsa-njr/Attendance-App-React-Native) — Expo attendance, shifts, leave and reports.
- [Nearbuy](https://github.com/Nearbuy-Team/Nearbuy) — separated marketplace services for users, listings, chat and payments.
- [HandyHub Mobile](https://github.com/PamMasina/handyhub-mobile) — Expo Router, worker profiles, Postgres/RLS and realtime.
- [ShiftCalendar](https://github.com/iTroy0/ShiftCalendar) — offline-first shift calendar and reminders.
- [Jobs React Native](https://github.com/ahmad-alhalwany/jobs-react-native) — reusable job search, detail and apply flow patterns.

## Product requirements extracted from the supplied QuickGig prototypes

### Worker app
- Bengaluru area selector and multi-area job filters; role/category, date range and search.
- Job detail with reporting time, dress code, venue, requirements and worker earnings.
- Apply flow with explicit worker agreement and job-specific consent.
- Applied jobs, upcoming shifts, attendance history and completed job history.
- Geo-tagged arrival evidence photo; check-in and check-out; show time and evidence state.
- Earnings ledger: available, pending, withdrawn, total earned, platform fee and withdrawal history.
- UPI/bank payout profile, withdrawal request, tier progression and ratings.
- Phone-first login; persistent secure session; regional language support.

### Business app
- Dashboard: active jobs, confirmed workers, applications awaiting review, completed jobs.
- Job creation: category, worker count, date, location, start/end, hourly pay, meals, transport, description.
- My jobs, applicant review, shortlist/accept/reject, worker assignment, completion and ratings.
- Business profile, contact details, verification/KYC state.
- Payment history, invoices, payment checkout and platform fee disclosure.

### Platform/admin
- Moderation queue, user/worker/business verification, reports and complaints.
- Platform fee configuration and auditable financial ledger.
- Job moderation, fraud flags, support and audit history.

## Architecture and implementation rules adopted

1. Keep one source of truth: QuickGig's Hono API + PostgreSQL/PostGIS + Drizzle. Do not copy Supabase/Firebase backends into this stack.
2. All lifecycle transitions must be server-authorized and validated; never trust client-provided status, pay, hours or totals.
3. For attendance, store raw evidence metadata (coordinates, accuracy, capture time, object key, server receipt time) and calculate distance on the server. Do not continuously track workers outside a shift.
4. Add offline attendance queuing only for explicit shift check-in/out actions; retry with idempotency keys and preserve original capture time.
5. Payments must use integer paise, immutable ledger entries, verified Razorpay webhooks and idempotent payout requests. No client-side balance arithmetic is authoritative.
6. Use geofence + accuracy thresholds and provide a documented manual-review path for poor GPS/indoor venues. QR fallback can be a later feature.
7. Keep worker data private; businesses can only access applicants for jobs they own. Admin access is audited.
8. Use reusable UI primitives, consistent design tokens, clear empty/loading/error states and accessible touch targets.
9. No third-party source code is copied into QuickGig by this research commit. Reimplement patterns independently and verify each dependency's current license and platform compatibility before adding it.

## Gaps versus the supplied prototype

The current QuickGig branch is still an early implementation. OTP endpoints, basic job posting/listing and initial applications exist in source, but real SMS/Hyperdrive credentials are not configured and builds/tests have not been run in this environment. Worker photo attendance, geofence check-in/out, full applicant list/assignment, job completion, ratings, payments/ledger/withdrawals, admin moderation, persistent token storage, push notifications and app store hardening remain to be implemented and verified. Do not describe the system as production-ready until those features and security controls are tested.
