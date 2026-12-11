# Independent final audit

This records the 9 December audit. The frontend and screenshots were subsequently redesigned on 10 December; current interface verification is in [UI_REDESIGN.md](docs/UI_REDESIGN.md), and the final remote submission check is in [SUBMISSION_VERIFICATION.md](docs/SUBMISSION_VERIFICATION.md). The dated results below remain historical evidence.

Audit date: 9 December 2026 (India). Scope: the supplied original Kenpath assessment, Docker-first instructions, existing implementation, source, real containers, database, browser, screenshots, and Git history. This report supersedes the historical initial verification. The project was repaired in place.

## Requirement verification

| Requirement | Independent evidence and result |
| --- | --- |
| React/Vite/JavaScript, Tailwind, Express, PostgreSQL, bcrypt, JWT, Recharts | Source and lockfiles inspected; application and production frontend built in Docker. Pass. |
| Registration, login, protected API, logout | API integration tests exercise actual PostgreSQL, bcrypt hashes, rejected credentials, unauthorized requests, and logout replay. Pass. |
| User isolation and parameterized SQL | Patient IDs come from authenticated identity; all input SQL values are parameters. Other-user reads/edits/deletes and reports rejected. SQL-shaped notes stored as literal text. Pass. |
| Reading CRUD | API and browser create, read, edit, delete, and confirmation workflows pass. |
| Required integer 40–600 value | Frontend and API reject missing, decimal, below/above bounds; accept 40 and 600. Exact assessment messages tested. PostgreSQL integer/check constraints provide another guard. Pass. |
| One reading per slot, maximum four per day | Four permitted slots plus unique `(user_id, reading_date, slot)` make a fifth row impossible. API serializes writes using a patient-row lock. Eight concurrent same-slot requests produce one success and seven conflicts; competing edits produce one success and one conflict. Pass. |
| Editing validation | Excludes the edited row from availability checks; validates missing/decimal/range values, dates, slots, duplicates and full destination dates. Pass. |
| Date validation | Impossible dates, year zero, malformed types, future dates and unknown slots rejected. Date-only values preserved. Asia/Kolkata defines today in frontend, API, database trigger, seed and worker. Midnight regression tests pass. |
| Daily report | Selected date only, every individual slot/value, highest/lowest/mean/count, friendly empty state. Pass. |
| Month-to-date | First day of selected month through selected date inclusive. Pass. |
| Previous calendar month | Entire preceding calendar month, independent of selected day. Tests cover leap February, January/year rollover, month boundaries, empty periods and rounding (40.25 becomes 40.3). Pass. |
| Responsive dashboard | Protected routes, registration/login, forms, confirmations, date selector, statistics, history, chart, success/error/loading/empty states verified in Chromium. Mobile width 390 has no document overflow. Pass. |
| Demo data and medical scope | Seed and screenshots use synthetic records; UI supplies no diagnosis/treatment recommendation. Pass. |
| Docker architecture | Frontend, backend, PostgreSQL, optional Redis/worker, isolated test PostgreSQL and runner exist. Automatic migrations, health gates, networking, persistent volumes, container-managed modules and Watch verified. Pass. |
| README, environment, seed, Notes, interview preparation | Portable instructions, all configurable variables, idempotent transactional seed and technical explanation present. No machine-specific absolute paths in Markdown. Pass. |
| Regular meaningful commits | Original implementation history retained; separate audit fixes committed. No fabricated or squashed history. Pass. |
| Screenshots or recording | Six actual Chromium screenshots regenerated and individually inspected; details below. Pass. |
| Public GitHub link and submission | Pending owner approval. No publication or assessment email performed. |

## All seven bonuses

| Bonus | Verification |
| --- | --- |
| Pagination | `GET /readings?page=&limit=` bounded, stable ordering, metadata; API and browser pagination pass. |
| Monthly Recharts line chart | Actual seeded readings plotted by slot for the preceding month; browser and screenshot verified. |
| Compose startup | Fresh clone with fresh project/network/volumes starts with documented Compose command; see Docker results. |
| React Testing Library form tests | Actual component submission and validation tests pass. |
| Redis reports | Real Redis keys, per-patient isolation, all three report types, repeated reads and positive TTL up to 300 seconds verified. Create/edit/delete change transactional report version, making old keys unreachable. Database fallback during Redis outage and recovery verified. |
| BullMQ reminders | Real worker processed an explicitly enqueued job: two eligible synthetic patients (zero and three readings), excluding a four-reading patient and doctors. One persistent scheduler uses `0 20 * * *`, `Asia/Kolkata`; restarting does not duplicate it. No external messages sent. |
| Doctor reports | Only assigned patient reports; patient-history and mutation endpoints forbidden. Real cached report denied immediately after assignment removal. Role cannot be self-selected at registration. |

## Actual test and build results

The final combined Docker test runner exited **0**:

| Check | Result |
| --- | --- |
| Backend integration/unit tests | **26 passed** |
| Frontend Vitest/React Testing Library tests | **23 passed** |
| Chromium Playwright tests | **4 passed** (36.6 seconds) |
| Total | **53 passed**, no failures |
| Backend syntax checks and frontend ESLint | Passed |
| Production frontend build | Passed, including explicit production build |
| Backend/frontend application `npm audit` | **0 vulnerabilities** |

Browser checks include full CRUD, all report periods, doctor view, chart/pagination, keyboard focus restoration, escaped note text, a deliberately failed delete, loading states, midnight in India from a non-India browser timezone, and Axe WCAG 2 A/AA and 2.1 AA checks on login, dashboard and reading dialog. Automated checks cover selected states and do not establish universal accessibility compliance.

Reproduce inside Docker:

```sh
docker compose --profile test run --build --rm test
docker compose exec frontend npm run build
docker compose exec backend npm audit
docker compose exec frontend npm audit
```

The raw final test log was retained locally under `artifacts/logs/final-audit-tests.log` (ignored generated log). Tests use only `postgres-test` on its separate test network. Real bonus assertions are reproducible with `docker compose exec backend node scripts/audit-bonus.mjs` after enabling the bonus profile and seeding the configured doctor. That script creates and removes only its own synthetic users. Runtime smoke checks use `server/scripts/verify-runtime.mjs`.

## Security findings and fixes

- **Logout replay fixed:** database session versions revoke copied JWTs and other existing sessions immediately. Repeated logout is idempotent; an expired/stale token cannot revoke a newer login. Migration 003 requires users with older cookies to sign in again.
- **JWT checks strengthened:** HS256 only, expected issuer/audience, UUID subject, numeric issue/expiry times, session version and lifetime no greater than one day. Missing-expiry, expired, wrong-algorithm and tampered tokens rejected. Cookie is HttpOnly/SameSite Strict; Secure is enabled in production mode. Database role/assignment checks remain authoritative.
- Passwords use bcrypt cost 12, never plaintext; byte-length limit prevents bcrypt truncation. Registration cannot elevate role. Auth throttling and rejected cross-origin writes reduce abuse. SQL parameters, explicit ownership predicates, role checks and database constraints were inspected and exercised.
- Reports authorize assignments before cache lookup. Keys include patient, report version, type and date. Versions update in the same transaction as writes. Short Redis command/connect timeouts preserve database fallback.
- Updated pinned base images and installed available Debian security fixes; nonroot application users, dropped capabilities, no-new-privileges, private database/cache networking and localhost-only HTTP bindings reduce exposure. Build contexts exclude private environment files. Dependency checksums avoid repeated startup downloads.
- Private environment credential values were checked against tracked history; no matches found. Only example environment files are tracked. Synthetic test credentials are intentional, isolated and documented.

### Remaining image vulnerability findings

At this audit's date, application lockfile audits were clean, but the locally retained Docker Scout SARIF reported **26 high, zero critical** findings after available patches (previously 31 high). The generated scan artifact is excluded from the submission; its findings are summarized below. These are scanner findings, not 26 demonstrated application exploits:

| Group | Findings and practical assessment |
| --- | --- |
| npm-bundled `tar` 7.5.22 | 22 high archive-related advisories. The application accepts no archive uploads or extraction. Bundled npm is build/development tooling. At audit time even latest npm 12.2.3 still declared this tar line; forcing tar 8 into npm internals was not adopted. Use trusted locked registry artifacts and update when supported upstream fixes land. [Example advisory](https://security-tracker.debian.org/tracker/CVE-2026-140250). |
| Debian glibc | Three high findings remain in bookworm despite upgrading to `2.36-9+deb12u15`. They concern locale/environment inputs; containers fix UTF-8 locale and the application does not expose locale/environment configuration to requests. Upstream/Debian fixes remain necessary. [Charset issue](https://security-tracker.debian.org/tracker/CVE-2026-146838), [catalog path issue](https://security-tracker.debian.org/tracker/CVE-2026-146837), [gettext issue](https://security-tracker.debian.org/tracker/CVE-2026-84243). |
| Scanner zlib attribution | One high finding maps CVE-2026-76844 to zlib. The [Debian tracker](https://security-tracker.debian.org/tracker/CVE-2026-76844) identifies webpack-dev-middleware instead; that package is absent. Retained transparently rather than suppressed. |

Available glibc, util-linux, PAM and zlib updates were actually installed. This is **not** a zero-CVE image certification or public production security approval. The SARIF covers the application backend image; it is not an exhaustive scan of every optional/test image.

## Bugs discovered and repaired

1. UTC today rejected valid early-morning India readings. Unified the India calendar and added API/database/browser regressions.
2. Clearing a cookie did not revoke stolen JWTs. Added session-version migration, bounded claims and idempotent revocation.
3. Mobile screen-reader-only table text escaped its scroll container, expanding the document to 588 pixels. Positioned the container; verified document width 390.
4. Several text/chart colors failed contrast. Darkened colors and added Axe checks.
5. Dialog focus was lost and delete errors appeared behind the dialog. Restored focus and made the error visible inside the confirmation.
6. Network/proxy failures could masquerade as empty data. Added explicit unavailable states and safe request errors; removed stale rows on failure.
7. A fixed host PostgreSQL port blocked a genuinely isolated fresh startup. Removed the unnecessary mapping and repeated with a new namespace and new volumes.
8. Every restart performed npm installation. Added lockfile stamps and verified healthy startup with an intentionally unreachable npm registry.
9. Seed/worker used UTC day boundaries and reminder schedule. Made seeding transactional with one India date and scheduled 20:00 IST; removed the legacy UTC scheduler.
10. Malformed date/slot inputs and report limits could cause incorrect errors. Added defensive checks and boundary tests. Added Redis command timeouts and worker failure logging.

## Docker and data-preservation verification

- Used an actual `git clone --no-local` into a local checkout; no host `node_modules`, existing application containers or existing database volumes were copied. Generated separate random credentials inside Docker.
- Performed `build --no-cache backend frontend`: real registry/package downloads, Debian security updates, dependency installation and frontend build succeeded. Build-time internet is required.
- The first fresh start exposed the database-port conflict above. After fixing it, started under the entirely new `sweety-clone-final` project with new networks/module/database volumes. PostgreSQL, API and frontend became healthy. Frontend proxy and real auth/CRUD/all-report smoke checks passed.
- Seed created 180 readings and two demo identities; repeat seed and full service restart preserved the same 180-row fingerprint. Restart with npm registry deliberately pointed at a closed port also passed.
- Compose Watch streamed frontend CSS changes (Vite HMR) and backend changes (restart). Temporary probes were removed and the checkout restored clean.
- Actually enabled Redis and BullMQ in isolated projects. Verified cache invalidation/isolation, assignment revocation, reminders and idempotent schedule. Stopped Redis/worker and verified API CRUD/reports still passed (about 2.45 seconds for the smoke script); restarted and verified recovery.
- Original application upgraded without resetting its data. Its real auth/CRUD/three-report smoke test passed and retained 180 readings, one user, and the identical ordered-content fingerprint `51789b9c565aba49392dd67246f92437`. The first legacy module-volume upgrade needed a one-time npm refresh; subsequent checksum-matching restarts skip it.
- Final operational status: original PostgreSQL, backend and frontend are all healthy; frontend `/api/health` returned HTTP 200 with database connected. Optional audit stacks were stopped after successful verification; their volumes remain. The original upgrade first exceeded the readiness wait while refreshing its old dependency volume; installation finished and the repeated `up -d --wait` passed.
- No database volumes were deleted. Audit stacks use distinct project names, environment files, ports and volumes. They can be stopped without volume deletion. No host npm/runtime/database install or policy bypass was used.

## Screenshots reviewed

All six files under `artifacts/screenshots/` are actual browser captures of the tested production frontend with synthetic seeded data. Each was opened and inspected:

| File | Verified content |
| --- | --- |
| `01-login.png` | Working login screen and demo application styling |
| `02-dashboard.png` | Daily report, four readings, statistics, history/chart |
| `03-previous-month.png` | Correct previous-calendar-month range and actual monthly statistics |
| `04-validation.png` | Real reading dialog and visible required-value error |
| `05-mobile.png` | 390-pixel responsive layout without page overflow |
| `06-doctor.png` | Assigned-patient report-only doctor view |

The captured December 9 daily report has four readings, min 86, max 137 and average 111.5. November 1–30 has 120 readings, min 86, max 158 and average 122.0. These are demonstration values, not medical guidance.

## Limitations and submission readiness

Mandatory functionality and all seven bonus implementations are verified. Local Docker assessment review is ready with the disclosed upstream image risks. Publication/submission remains pending owner approval; a public GitHub URL cannot be verified before publication. The fresh checkout was cloned locally from Git, not from an unpublished public remote.

Reminders were executed immediately through the real queue and scheduler metadata was checked; the audit did not wait until the next 20:00 scheduled occurrence. The worker has no separate Docker healthcheck: its running state, Redis connection and successful processed job provide liveness evidence. Accessibility checks cover selected Chromium states; Safari/Firefox and a manual screen-reader audit remain future work. India is the explicit application timezone, not a per-patient preference.

Public production deployment still needs HTTPS/static hosting, backup/restore drills, managed secrets, administrative doctor provisioning, least-privilege database accounts, monitoring, and resolution/review of upstream image advisories. This demo is not a clinical decision system.

Before submission: obtain approval, publish with existing meaningful history, add the public repository URL to the checklist, clone that URL once, follow README, and submit the six screenshots or an optional 2–3 minute recording. See [submission checklist](docs/SUBMISSION.md) and [interview preparation](docs/INTERVIEW.md).
