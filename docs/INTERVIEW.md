# Technical interview preparation

## Explain the application in a minute

Sweety is a patient-owned glucose journal. A patient signs in, enters a whole-number glucose value for one of four fixed slots on a date, and sees daily, month-to-date, and previous-calendar-month reports. The React dashboard calls an Express API through Vite's `/api` proxy. PostgreSQL persists users, readings, and doctor assignments. Docker Compose starts the application without host Node or PostgreSQL. Redis report caching and a BullMQ reminder worker are optional.

## Why these database constraints?

The reading value is an integer with a check from 40 to 600. The slot has exactly four permitted values. A unique constraint on `(user_id, reading_date, slot)` prevents duplicates and, together with the four-value slot constraint, proves that no user can have more than four daily entries. A database trigger rejects future dates. The API also validates these rules to return friendly assessment-specific errors.

An application-only "count then insert" check races when two requests arrive together. Every mutation locks that patient's user row in a transaction before checking slots and writing. This serializes writes for one patient while allowing different patients to proceed independently. Database constraints provide a second layer of protection. Updates exclude their own ID when checking slot availability.

## Explain the three reports precisely

For 15 October 2026, daily means 15 October, month-to-date means 1–15 October inclusive, and monthly means 1–30 September. It never means a rolling 30-day window. Internally ranges use `>= start` and `< endExclusive`; previous month ends at the first day of the selected month. UTC date arithmetic handles December-to-January and February leap years. PostgreSQL computes `round(avg(value), 1)` and the UI formats averages with one decimal. Empty reports return count zero and null min/max/average.

Reports use a repeatable-read transaction so aggregate statistics and detailed readings are consistent if another request writes during calculation. Daily reports include all recorded slot/value pairs. The chart shows actual per-slot values for the previous month rather than implying interpolated clinical measurements.

## How are users isolated?

bcrypt hashes passwords with cost 12. The JWT contains the user ID, is signed with a secret from the environment, and expires after one day. An HttpOnly/SameSite=Strict cookie avoids exposing the token to application JavaScript. The API verifies issuer, audience, signature algorithm, and expiry, then loads the user's current role from PostgreSQL. Patient queries always filter by the authenticated ID. Other-user entry IDs return 404. Registration cannot choose a doctor role.

Doctors cannot use reading-management endpoints. Before accessing a report, the API checks the `doctor_patients` table for the requested patient. This check happens even on cache hits, so revoked assignments cannot retain cached access. Public role/assignment mutation is deliberately absent. Cross-origin writes are rejected, and authentication attempts are rate limited.

Logout increments the account session version and clears the cookie. Every authenticated request compares its JWT version with PostgreSQL, preventing replay of old JWTs after logout. This intentionally signs the account out on all devices.

## How does optional caching stay correct?

Every successful reading mutation increments the patient's `report_version` in the same transaction as the change. Cache keys include that version, the patient, report type, and selected date. A mutation immediately changes the address of every report for that patient; old entries expire after five minutes. This avoids a race or stale data when a Redis deletion fails during an outage. With Redis disabled or unavailable, PostgreSQL computes the report directly.

## What does the worker do?

A BullMQ scheduler produces a daily job at 20:00 Asia/Kolkata (IST). The worker counts today's readings for each patient, including zero readings through a left join, and logs reminders for counts below four. It excludes doctor accounts. It does not send external messages or log medical values. Scheduling uses an idempotent scheduler ID; shutdown waits for worker and database connections to close.

## Why Docker and a separate test network?

Pinned Node, PostgreSQL, and Redis images give reviewers a repeatable setup. Service DNS names handle internal networking. Database/API readiness gates startup, migrations are transactional and tracked, and named volumes preserve data. Source synchronization uses Compose Watch because the Windows workspace is on a network share Docker cannot bind-mount. All application dependencies stay in images/volumes.

The test runner and `postgres-test` share their own network and volume. The runner rejects destructive setup unless its database host/name/environment exactly identify the test service. Backend integration tests use a real PostgreSQL database, frontend form tests use React Testing Library, and Chromium exercises the production frontend through its real API proxy. Tests verify business rules and access boundaries, including concurrent inserts and report period edge cases.

## Tradeoffs and next steps

India today is used consistently across client, server, database guard, seeding, and reminders. Per-patient timezone preferences would need a separate timezone model. The local stack is designed for reviewer setup, while production needs HTTPS, static hosting, controlled doctor administration, secret management, least-privilege database accounts, account recovery, audit trails, backups, and CI. The application records and summarizes readings; it does not diagnose or recommend treatment.

## Explaining the Sweety 2.0 frontend

The redesign changes presentation while keeping the server as the authority for identity, ownership, validation and report calculations. Daily progress and slot actions fetch the selected day's daily report even when the summary is switched to month-to-date or the previous month. Empty glucose values remain absent rather than becoming demonstration numbers.

The sign-out confirmation is a UI gate around the existing revoking logout endpoint. Native dialogs supply top-layer semantics; the shared wrapper adds keyboard containment, focus restoration, entry/exit transitions and protection while a request is pending. A ref prevents a second request synchronously, before React finishes rendering the disabled state. Cancellation makes no API call, and closing dialogs become inert to prevent a late confirmation click.

Three.js draws custom geometry through React Three Fiber. Its code loads on first visibility, and unsupported WebGL uses an SVG fallback. The canvas remains mounted after its first appearance so scrolling and theme changes do not repeatedly recreate the context. Demand rendering, bounded pixel ratio, a 30-Hz animation interval and visibility/reduced-motion checks control rendering work. Motion handles UI transitions; CSS provides card perspective and shared theme tokens.

The theme uses local storage only for a light/dark preference. Authentication remains in an HttpOnly cookie. Statistical counters expose the final value to assistive technology while animating a separate visual value. Browser tests cover the fallback during workflows and render actual geometry in a dedicated software-WebGL test. Automated accessibility checks wait for finite entry animations to finish before measuring final text contrast.
