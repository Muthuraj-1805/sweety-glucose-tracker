# Historical implementation verification · 9 December 2026

This records the earlier implementation run. The independent audit, current fixes, and current results are in [FINAL_AUDIT.md](../FINAL_AUDIT.md).

All application commands and checks ran inside Docker on the supplied Windows machine. The core application remains available at http://localhost:5173 with its health endpoint at http://localhost:5000/api/health.

## Final combined test run

Command executed:

```powershell
docker compose --profile test run --build --name sweety-verification test
```

The runner exited **0**. Results:

| Check | Actual result |
| --- | --- |
| Backend integration tests against isolated PostgreSQL | **20 passed, 0 failed** |
| Frontend Vitest / React Testing Library tests | **16 passed, 0 failed**, including 11 reading-form tests |
| Chromium tests against the production frontend and test API | **2 passed, 0 failed**; 18.3 seconds |
| Backend syntax checks | Passed |
| Frontend ESLint | Passed |
| Production Vite build (`NODE_ENV=production`) | Passed, no chunk-size warning |
| Repeated migrations and seeds | Passed; no duplicate demo entries or changed existing password hash |

**Total: 38 passing tests.** The final runner log is stored locally at `artifacts/logs/verification-final.log` (logs are Git-ignored). Screenshots are committed separately. Failed intermediate runs were not treated as passes: initial resource-sensitive unit timeouts were fixed with sequential execution and a bounded timeout; Chromium exposed an accessible-button-name mismatch and an incorrect substring count assertion, both corrected before this final complete run.

## Mandatory functionality verified

- Registration, normalized email, bcrypt hashing, correct/incorrect login, identity, unauthorized requests, tampered/expired JWTs, logout cookie clearing, and role-escalation prevention.
- Patient-scoped reading creation, retrieval, editing, deletion, filtering, page/limit pagination, and cross-user isolation.
- Missing glucose, decimals, invalid types, below-40/above-600 values, accepted boundaries 40 and 600, future/impossible dates, invalid slots, duplicate slots, maximum four entries, and edits into occupied/full days.
- Concurrent submissions: four accepted entries, one rejected conflict, no duplicate slots or fifth entry.
- Database value/slot/uniqueness/future-date constraints independently verified with SQL.
- Daily details and statistics, month-to-date inclusive end, previous calendar month, one-decimal rounding, empty periods, month/year boundaries, and leap years.
- React form validation, actual production-browser CRUD/authentication/report flows, mobile rendering, and account isolation.

## Optional features verified

All seven assessment bonuses are implemented:

1. Page/limit API pagination; browser moved between pages of the 180-row demo history.
2. Recharts monthly lines; browser verified rendered lines and captured desktop/mobile views.
3. Docker Compose database and application startup.
4. React Testing Library reading-form tests.
5. Real Redis cache entries were asserted after reads and after create/edit/delete. Versioned keys invalidate old reports; live CRUD/report checks also passed with Redis stopped and caching disabled.
6. A real BullMQ job processed a temporary synthetic patient with zero readings. Worker logs showed `daily-reminder`, count 0, and completion with `reminders: 1`. The temporary patient was removed afterward.
7. Doctor reports were checked for assigned patients only. API tests rejected unassigned access and all reading-management requests, and verified immediate denial after assignment revocation. Chromium captured the assigned-patient, report-only dashboard.

## Runtime, persistence, and packaging

- Docker CLI 29.10.1 and Compose 5.8.1 connected to the running Linux engine.
- Required frontend, backend, worker, and test images were built; pinned PostgreSQL and Redis images were pulled and executed.
- First core startup initialized an empty persistent database and applied both migrations automatically.
- Core PostgreSQL, backend, and frontend reached healthy status. The isolated PostgreSQL service also reached healthy status. Bonus Redis/worker were started and tested, then stopped to verify core-only operation.
- Health worked directly and through Vite's proxy. Live synthetic-account authentication, CRUD, and all three report routes passed through both paths.
- All **180** development demo readings survived container recreation and a full PostgreSQL/backend/frontend restart. The ordered reading-content fingerprint remained **`51789b9c565aba49392dd67246f92437`**. The development database was never truncated or used for destructive automated test setup.
- Local credentials were absent from tracked files and Git history; `.env` is ignored. Synthetic isolated-test credentials are intentionally separate from development credentials.
- After verification, the isolated test database and optional Redis/worker were stopped. Only the three healthy core services remain running; the 180-reading development fingerprint is unchanged.
- No host Node/npm/PostgreSQL/Redis installation or host dependency installation was performed. No database volumes were deleted. No Windows execution policies were changed.

## Real screenshots

Captured by Chromium against the working production build using synthetic demo data:

- [Login](../artifacts/screenshots/01-login.png)
- [Desktop dashboard and daily report](../artifacts/screenshots/02-dashboard.png)
- [Previous-calendar-month report](../artifacts/screenshots/03-previous-month.png)
- [Four-reading validation](../artifacts/screenshots/04-validation.png)
- [Mobile dashboard](../artifacts/screenshots/05-mobile.png)
- [Assigned-patient doctor reports](../artifacts/screenshots/06-doctor.png)

## Remaining limits and approval steps

The original network-share environment rejected source file-watch notifications. A local checkout supported hot reload; reviewers should use a local Git checkout.

"Today" uses UTC. Doctor provisioning/assignment is administrative and demonstrated through seeding. Logout clears the cookie but does not revoke already-issued JWTs before expiry. The supplied deployment is for local review; production security/operations improvements are documented in README Notes and interview preparation.

The repository has not been published and no assessment email has been sent. A public GitHub link and final submission await owner approval; see [SUBMISSION.md](SUBMISSION.md).
