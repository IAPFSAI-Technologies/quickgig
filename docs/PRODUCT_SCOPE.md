# QuickGig product scope

The Worker and Business HTML prototypes supplied by the client define the target workflows. Payment functionality is explicitly excluded from the current delivery phase.

## Worker app

1. Phone OTP sign-in and persistent secure session.
2. Worker profile: name, headline, skills, languages, experience, city, availability.
3. Multiple preferred work areas and job search by keyword, category and date range.
4. Job details: schedule, venue, duties, reporting instructions, dress code, meals, transport and hourly rate (display only).
5. Versioned worker agreement acceptance before applying.
6. Application status and selected/upcoming shifts.
7. Shift arrival and departure photo evidence with GPS coordinates and accuracy; server-side venue geofence checks.
8. Offline attendance retry: failed check-in/out attempts are queued locally and retried on reconnect.
9. Completed shift history, approved hours, ratings, reputation tier progress and in-app notifications.

## Business app

1. OTP sign-in and business organization profile.
2. Dashboard metrics: active jobs, pending applicants, confirmed workers and completed jobs.
3. Job creation: title, category, headcount, venue coordinates/address, date/time, hourly rate, reporting instructions, dress code, meals and transport.
4. Job listing management and cancellation.
5. Applicant profile review, shortlist, accept, reject and capacity-safe assignment.
6. Assigned shift attendance and evidence review; approve hours.
7. Rate workers after approved completed shifts; mark a job complete only after all assigned shifts are completed and approved.

## Verified Work Records module

This module replaces payment as the primary value-delivery mechanism for the current phase:

- **Worker side:** completed shift history, business-approved attendance records, verified working hours, business reviews and ratings, and reputation tier (Bronze/Silver/Gold).
- **Business side:** completed workforce assignments, worker-wise attendance records, approved working hours and job completion history.
- **Platform side:** work verification records, attendance approval history and audit trail, structured for future payment integration.

## Worker reputation tiers

| Tier | Completed shifts required |
|---|---|
| Bronze | 10 |
| Silver | 50 |
| Gold | 100 |

## Platform operations

- Worker and business verification controls.
- Reports, moderation case lifecycle, audit trail and platform overview.
- In-app notification records for important workflow changes.
- Admin access via API only — no admin UI in this delivery.

## Payment excluded

The current phase does not include: payment collection, Razorpay, wallets, earnings balances, financial ledger, withdrawals, payouts, refunds or invoices. Hourly rate is stored and displayed as job information only; no money movement is performed.

When payment is added in a future phase it will be a separate module that connects to the existing work records.

## Acceptance and security gates

- A worker can apply once per job and must accept the current agreement version.
- A business can only view and manage its own jobs, applicants and shifts.
- Accepted assignments cannot exceed the job's required headcount; the database job row is locked during acceptance.
- Check-in/out requires an assigned worker, valid shift, uploaded evidence, acceptable GPS accuracy and server-side geofence validation.
- Check-out requires a prior check-in; attendance approval is a separate business action.
- A job cannot be completed until every assigned worker has completed the shift and attendance is approved.
- Sensitive admin actions and workflow transitions are audited.
- Phone, identity and location data are access-controlled and minimized.
- Both mobile apps handle loading, empty, error and success states.
- Unit/integration tests (34+ backend assertions), typecheck, migration checks and physical-device tests must all pass before production use.
