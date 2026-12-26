# QuickGig product scope from supplied prototypes

The two supplied HTML prototypes are the product reference for the first complete release. They are prototypes, not proof of backend capability. Preserve their core workflows while improving data integrity, accessibility and security.

## Worker journey
1. Choose Bengaluru or a neighbourhood; select multiple work areas.
2. Browse jobs; filter by title/category, location and date range.
3. Open job details: work date, shift time, reporting time, dress code, venue, duties, important instructions, worker rate and estimated earnings.
4. Review and accept the worker agreement for that job; record agreement version and timestamp.
5. Apply; show application status and business decision.
6. When selected, view upcoming shift and attendance instructions.
7. At venue, capture arrival photo and location; submit check-in. At end of shift, submit check-out. Handle offline submissions safely and clearly.
8. Show completed work, verified hours, earnings, pending/available/withdrawn balances, platform fee transparency, payout method and withdrawal requests.
9. Show worker tier progression and ratings based on completed/verified work.

## Business journey
1. Business account and organization profile; contact, phone, email, address and category.
2. Dashboard metrics: active requirements, confirmed workers, applications awaiting review, completed jobs.
3. Create requirement: title, category, headcount, date, work address, start/end time, hourly customer rate, meals, transport and detailed requirements.
4. See a clear wage estimate and separately disclosed platform fee before publishing.
5. Manage own requirements; review applicant profiles; shortlist, accept, reject and assign within headcount.
6. Communicate job instructions and changes.
7. Review attendance evidence and approved hours; complete shift; resolve disputes; rate worker.
8. View invoices, charges, payment status and history.

## Admin journey
- Moderate requirements and reports.
- Verify business and worker identity/status.
- Audit attendance exceptions, job changes and financial actions.
- Configure pricing/fees and view platform performance.

## Money model from the prototype
The prototype illustrates ₹100/hour worker pay plus ₹10/hour platform fee, minimum ₹110/hour customer rate. Treat this as a configurable product default only—not a hardcoded universal price. Persist all money in integer paise. Show the customer rate, worker rate and platform fee separately; compute payable hours from approved attendance, not the mobile client.

## Release acceptance gates
- A worker can apply only once per job and cannot apply to unavailable/filled jobs.
- A business can only view/manage its own jobs and applicants.
- Accepted headcount cannot exceed workers_needed.
- Attendance check-in requires an accepted assignment, valid time window, acceptable location accuracy and server-side geofence validation (or audited manual exception).
- A check-out must follow a check-in; duration and overtime are server-computed.
- Earnings and withdrawals are derived from immutable ledger events; client never writes balance totals.
- Payment webhooks are signature-verified and idempotent.
- Sensitive operations are audited; phone, identity and location data are access-controlled.
- Both apps show loading, empty, error, offline and success states.
- Unit/integration tests, typecheck, migration checks and physical-device attendance tests pass before production release.
