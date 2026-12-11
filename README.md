# Sweety · Blood Glucose Tracker

A responsive glucose journal with a sparkling yellow-gold 3D interface over emerald and midnight navy, built for the Kenpath Junior Full Stack Developer assessment. Patients can record up to four daily readings, view their history, and explore daily, month-to-date, and **previous calendar month** reports. Assigned doctors have report-only access. All data in the seed and screenshots is synthetic. The application provides no diagnosis or treatment recommendations.

Stack: React 19, Vite, JavaScript, Tailwind CSS, Recharts, Node.js 24 LTS, Express, PostgreSQL 17, bcrypt, JWT cookies, Docker Compose, and optional Redis 7/BullMQ. Dependencies are pinned in npm lockfiles. Application processes run as the unprivileged `node` user.

## Fresh-machine Docker setup

Only Docker with Compose v2.32+, a browser, and access to the source are required on the host. On Windows, use Docker Desktop with Linux containers. Git is needed only for cloning and commits. **Do not install Node.js, npm, PostgreSQL, Redis, or application dependencies on the host.**

Clone the public `main` branch and enter the project:

```sh
git clone --branch main https://github.com/Muthuraj-1805/sweety-glucose-tracker.git
cd sweety-glucose-tracker
```

```powershell
docker --version
docker compose version
docker info
```

Start Docker Desktop if the last command cannot connect to the engine. Do not bypass administrator security policies.

Create `.env` on a fresh checkout. If PowerShell scripts are permitted, run ` .\scripts\init-env.ps1 `; it refuses to overwrite an existing file. If scripts are restricted, run these individual Docker commands without changing the execution policy:

```powershell
docker create --name sweety-env --workdir /app node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f node /app/env.mjs
docker cp scripts/env.mjs sweety-env:/app/env.mjs
docker start --attach sweety-env | Set-Content -LiteralPath .env -Encoding ascii
docker rm sweety-env
```

This generates random local database, JWT, demo patient, and demo doctor credentials **inside Docker**. Run it only when `.env` does not yet exist. Alternatively, copy `.env.example` in your editor and fill its empty credentials with independent random values. For bash, the `docker start --attach sweety-env` output can be redirected with `> .env`. `.env` is ignored by Git and excluded from build contexts.

On Linux/macOS, use the same `docker create` and `docker cp` lines, then replace the PowerShell output line with `docker start --attach sweety-env > .env` and run `docker rm sweety-env`. Keep the generated `.env` private and do not overwrite an existing deployment's credentials.

The reviewed base images are pinned by digest: Node 24.23.0, PostgreSQL 17.12, and Redis 7.4.12. Changing Docker project names (`docker compose -p <name> ...`) isolates networks, containers, and volumes; use different host ports in each environment file when running two copies.

Application images apply available Debian security updates at build time. Application processes run without Linux capabilities and with privilege escalation disabled. Whole-image scanners include OS packages and npm's bundled tools, which `npm audit` of this application's lockfiles does not cover; current findings and upstream limitations are recorded in `FINAL_AUDIT.md`. A clean application dependency audit is not a claim of zero image CVEs.

| Environment variable | Meaning |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER` | Development database identity; defaults `sweety` |
| `POSTGRES_PASSWORD` | Required unique database password |
| `JWT_SECRET` | Required random secret, at least 32 characters |
| `FRONTEND_PORT`, `BACKEND_PORT` | Optional host ports, default 5173 and 5000 |
| `REDIS_ENABLED` | Optional cache switch, default `false` |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | Synthetic patient seed login; password 10–72 UTF-8 bytes |
| `DEMO_DOCTOR_EMAIL`, `DEMO_DOCTOR_PASSWORD` | Optional doctor seed login; doctor is created only when both are set |

Start the complete core application:

```powershell
docker compose up --build -d
docker compose ps
docker compose exec backend npm run seed
```

Open <http://localhost:5173>. Register your own account or use `DEMO_EMAIL` and `DEMO_PASSWORD` from your private `.env`. With doctor seed variables configured, sign in with those to view the assigned demo patient's reports.

- API base: <http://localhost:5000/api>
- Backend readiness: <http://localhost:5000/api/health>
- Frontend/API integration: <http://localhost:5173/api/health>

The backend automatically applies numbered migrations before accepting traffic. PostgreSQL readiness gates the backend; backend readiness gates the frontend. Vite listens on `0.0.0.0` and proxies `/api` to `http://backend:5000`. Database and Redis ports are not exposed to the host. Application HTTP ports bind only to `127.0.0.1`.

## Development, database, and operations

```powershell
# Sync edited source into containers and enable development reloads.
docker compose watch

# Follow service logs.
docker compose logs -f frontend backend

# Rebuild/recreate after source, image, or dependency changes.
docker compose up --build -d

# Apply migrations manually (normally automatic).
docker compose exec backend npm run migrate

# Seed or safely repeat the seed.
docker compose exec backend npm run seed

# Stop; keep containers and data.
docker compose stop
docker compose start

# Remove project containers/networks; preserve all data volumes.
docker compose down

# Code checks inside containers.
docker compose exec backend npm run lint
docker compose exec frontend npm run lint
```

Run `docker compose watch` in a second terminal for hot reloading. Images contain the source; Compose Watch streams edits without bind mounts. Vite applies HMR and backend edits restart the server and migrations. This supports Windows network-share workspaces that Docker cannot bind-mount. If a network filesystem does not emit change events, use a local checkout or rebuild after editing. The detached startup command alone does not monitor source edits.

Use a local Git checkout for development. Some network shares reject bind mounts and file-watch notifications; on those shares, rebuild after editing or clone the repository onto a local disk. No execution-policy or administrator-policy changes are needed.

`node_modules` resides in named container volumes. A lockfile checksum refreshes dependencies with container-only `npm ci` only when the volume differs from the image. Matching volumes start without npm downloads, including after a restart. Package changes require regenerating the lockfile in a Docker container and rebuilding; never run host npm. For a workspace without bind-mount support, use `docker create`, `docker cp` to copy package files in, `docker start --attach` to run npm in that helper, and `docker cp` to copy the resulting lockfile back.

Migrations use an advisory lock and one transaction, with applied versions recorded in `schema_migrations`. The seed is transactional and advisory-locked. It adds up to 180 sample entries covering today and the preceding 44 days, including the previous month. Repeating it on the same day does not duplicate entries or replace existing passwords. It preserves existing readings in occupied slots. Repeating on later days adds new days and does not delete history.

The `postgres_data` named volume survives restarts, container recreation, rebuilds, and `docker compose down`. Test data and Redis use separate named volumes. **Do not run `docker compose down -v`** unless you deliberately intend to destroy this project's data. No project script deletes database volumes. Changing credentials in `.env` does not modify an initialized PostgreSQL database; retain the original values or intentionally administer it.

Docker init forwards signals. SIGTERM/SIGINT drains API requests and closes database/cache connections; the worker closes its jobs/queue/database. Graceful shutdown has a bounded timeout.

## Required behavior

Each patient has four slots per calendar date:

1. Morning (fasting): `morning`
2. After breakfast: `after_breakfast`
3. After lunch: `after_lunch`
4. After dinner: `after_dinner`

Values must be whole numbers from 40 through 600 mg/dl. The form and API use the assessment's exact messages for missing values, out-of-range/decimal values, duplicate slots, full days, and future dates. Editing excludes the edited record from availability checks but enforces all other rules. API writes lock the patient's database row inside a transaction. Database integer/check/unique constraints independently guarantee valid values, permitted slots, and no more than four entries per day. A database trigger rejects future dates. Both date and slot are required; impossible dates are rejected. Optional notes are limited to 500 characters.

Reading dates are date-only values. Asia/Kolkata (IST) defines "today" consistently on the client, API, database guard, seed, and reminder worker; the date itself is never shifted by browser timezone. All report ends are exclusive internally and displayed inclusively in the dashboard.

| Report | Range for selected date 15 October 2026 |
| --- | --- |
| Daily | 15 October only, with each slot and value listed |
| Month to date | 1–15 October inclusive |
| Previous month (`monthly`) | **1–30 September**, regardless of the selected October day |

Reports return highest, lowest, arithmetic mean rounded to **one decimal place**, and count. The UI keeps the average's trailing `.0`. Empty reports show friendly messages, zero count, and null statistics. Date calculations handle month/year boundaries and leap years. The monthly Recharts chart plots separate slot lines for the entire previous month, with actual values in tooltips; the report statistics can independently show any of the three periods.

Authentication uses bcrypt cost 12 and a one-day JWT in an HttpOnly/SameSite=Strict cookie. Passwords are never stored in plaintext or returned by the API. Registration cannot set a role. Authenticated patient queries always include their own user ID. Patients cannot request another patient's reports. Doctors can list assigned patient names and view their reports, including daily reading details; they cannot access the patient reading-history API or create/edit/delete entries. Assignment authorization is rechecked before cache access, so revoking an assignment removes access even if a report was cached.

The demo doctor assignment is created by the seed. There is no public role-change or assignment endpoint. In a real deployment an administrator would provision doctors and assignments through a controlled administrative workflow. The local development stack uses HTTP; production cookie security is enabled by `NODE_ENV=production` and requires HTTPS.

Migration 003 adds server-side session revocation. Users with cookies issued before this migration must sign in again; stored readings and password hashes are preserved.

## API reference

| Method and route | Payload or query |
| --- | --- |
| `GET /api/health` | PostgreSQL readiness; optional cache status |
| `POST /api/auth/register` | `{name,email,password}`; password 10–72 bytes |
| `POST /api/auth/login` | `{email,password}` |
| `POST /api/auth/logout` | Clear cookie and revoke all existing account sessions; idempotent |
| `GET /api/auth/me` | Signed-in identity and role |
| `GET /api/readings` | `page`, `limit` (1–100), optional inclusive `from`/`to` dates |
| `POST /api/readings` | `{date:"2026-10-15",slot:"after_lunch",value:125,notes?:"..."}` |
| `GET /api/readings/:id` | Own reading |
| `PUT /api/readings/:id` | Full replacement using the create payload |
| `DELETE /api/readings/:id` | Own reading; returns 204 |
| `GET /api/reports/daily` | `date=YYYY-MM-DD` |
| `GET /api/reports/month-to-date` | `date=YYYY-MM-DD` |
| `GET /api/reports/monthly` | `date=YYYY-MM-DD`; previous calendar month |
| `GET /api/patients` | Doctor's assigned patients only |

Doctors must add `patientId=<assigned UUID>` to report queries. Validation errors return 400, authentication failures 401, denied role/assignment access 403, missing or other-user reading IDs 404, and duplicate/full-day conflicts 409. All SQL user inputs are parameterized. Cross-origin write requests are rejected and authentication attempts are rate limited.

## Container-only tests and production build

```powershell
docker compose --profile test run --build --rm test
```

The runner applies migrations, runs API integration tests and syntax checks, seeds demo data twice, runs ESLint and frontend unit/component/form tests, builds the production frontend, then starts a test API and Vite preview for real Chromium tests. No test setup uses the development database. `postgres-test` and `test` share a separate test-only network and volume; the runner's destructive test setup refuses to run unless `NODE_ENV=test`, `PGHOST=postgres-test`, and `PGDATABASE=sweety_test` all match. Only isolated test users/readings are truncated.

Coverage includes authentication/hash verification, unauthorized access, patient and doctor isolation, reading CRUD, all required validation errors and boundaries, concurrent inserts, pagination, exact report calculations and rounding, empty periods, leap/year/month boundaries, database constraints, seed idempotence, React Testing Library form validation, frontend/API integration, production-browser flows, mobile layout, and screenshots of synthetic data.

For reusable test artifacts:

```powershell
docker compose --profile test run --build --name sweety-verification test
docker cp sweety-verification:/workspace/artifacts/. ./artifacts/
# On failure, optionally copy Chromium traces:
docker cp sweety-verification:/workspace/client/test-results ./test-results
# Remove only the stopped runner when finished; its database volume is retained.
docker rm sweety-verification
```

Run a standalone production frontend build:

```powershell
docker compose exec frontend npm run build
docker build --target production-build -t sweety-client-build ./client
```

`production-build` contains compiled assets; Vite/preview here is used for local assessment review. A public production deployment would use a static server/reverse proxy and HTTPS.

## Optional Redis and BullMQ

Core authentication, CRUD, reports, doctor views, and charts work without these services. To enable the bonus services, set `REDIS_ENABLED=true` in `.env` and run:

```powershell
docker compose --profile bonus up --build -d
docker compose logs -f worker redis
```

The explicit flag controls API cache use; the Compose profile controls creation of Redis and the worker. Profiles do not automatically inject environment into other services.

Reports are cached for five minutes. A report version is incremented in the **same PostgreSQL transaction** as every successful create/update/delete and seed. The cache key includes patient ID, version, report type, and selected date. Mutation immediately makes old cached results unreachable; stale keys expire. This remains safe when Redis is offline during a mutation. Redis errors fall back to PostgreSQL. Health remains green when the database is available. Reports are computed from a repeatable-read transaction so statistics and individual entries describe the same database snapshot.

BullMQ logs a reminder for each patient with fewer than four readings today at 20:00 Asia/Kolkata (IST). It sends no email or external messages and logs no glucose values or emails. `upsertJobScheduler` keeps the daily schedule idempotent. To enqueue an immediate verification job:

```powershell
docker compose --profile bonus run --rm -e REMINDER_RUN_ONCE=true worker
```

This also starts a worker; stop it with Ctrl+C after completion. The already-running worker may process the job, so check `docker compose logs worker` too. To return to core only, set `REDIS_ENABLED=false`, run `docker compose --profile bonus stop worker redis`, then `docker compose up -d`.

## Troubleshooting

- **Docker unavailable:** start Docker Desktop and select Linux containers. Resolve permissions with your administrator; do not bypass policies.
- **PowerShell script blocked:** use the individual Docker environment commands above. No execution-policy changes are needed.
- **Mapped-drive mount error:** the supplied Watch setup has no source bind mounts. Rebuild after edits if the network share does not emit watch events, or use a local checkout.
- **Port conflict:** change `FRONTEND_PORT` or `BACKEND_PORT` in `.env`, recreate containers, and use the corresponding URL. Use `localhost` in the browser to match the configured origin.
- **Unhealthy backend:** inspect `docker compose logs postgres backend`. Compose rejects missing database credentials, and the API rejects JWT secrets shorter than 32 characters.
- **Credentials stopped working after editing `.env`:** PostgreSQL initializes credentials only on its first empty-volume startup; rebuilding does not reset passwords or stored data.
- **Download/build errors:** check Docker Desktop's proxy and network access to Docker Hub, npm, Debian, and Playwright distributions. Retry after connectivity is restored.
- **Resource pressure:** Chromium and image layers require sufficient Docker Desktop disk/RAM. Browser/OS dependencies are installed only inside the test image.

## Container network

```mermaid
flowchart LR
  Browser -->|localhost:5173| Frontend
  Browser -->|localhost:5000/api/health| API
  subgraph Core[Default Docker network]
    Frontend[React / Vite / Tailwind / Recharts] -->|/api proxy: backend:5000| API[Express / Node 24]
    API -->|postgres:5432| DB[(PostgreSQL 17)]
    API -. optional cached reports .-> Redis[(Redis 7: bonus)]
    Worker[BullMQ worker: bonus] --> Redis
    Worker --> DB
  end
  DB --> Data[(Persistent postgres_data)]
  subgraph Isolated[Separate test network]
    Test[API tests / RTL / Vitest / Chromium] --> TestDB[(postgres-test)]
  end
  TestDB --> TestData[(Separate postgres_test_data)]
```

Node's release policy is documented by [Node.js](https://nodejs.org/en/about/previous-releases). Reminder scheduling follows [BullMQ job schedulers](https://docs.bullmq.io/guide/job-schedulers/).

## Submission and interview preparation

Target completion: **10 December 2026**. Official deadline: **11 December 2026**.

- Track implementation and verification in [TASKS.md](TASKS.md).
- Use the real screenshots in `artifacts/screenshots/` after the browser verification run; these are generated from a working application, not mockups.
- Public repository: [Muthuraj-1805/sweety-glucose-tracker](https://github.com/Muthuraj-1805/sweety-glucose-tracker). The owner authorized publishing the golden UI screenshot update to `main`; the assessment email has not been sent.
- Review the technical discussion in [docs/INTERVIEW.md](docs/INTERVIEW.md).
- Read the actual [verification results](docs/VERIFICATION.md) and [submission checklist](docs/SUBMISSION.md).
- Read the final [remote submission verification](docs/SUBMISSION_VERIFICATION.md) for the six official requirements and current test results. The independent [security audit](FINAL_AUDIT.md) and earlier implementation verification remain dated historical evidence.
- Include the README, `.env.example`, migrations, seed script, tests, screenshots, and meaningful Git history. Exclude `.env` and test credentials specific to your local machine.

## Latest golden 3D screenshot gallery

Captured from the running Docker production preview with synthetic demo readings. Playwright waits for report data, charts, fonts, transitions and actual WebGL pixels. The animated-dashboard image is a still captured after verifying that the 3D frames change and the metallic shine is active; screenshots do not convey the animation itself. These files replace the earlier UI images at their original paths.

![Latest golden 3D dashboard with synthetic readings](artifacts/screenshots/02-dashboard.png?v=gold-3d-20261210)

Click an image to inspect it at full resolution.

| Login | Registration |
| --- | --- |
| ![Golden login with reflective 3D glucose meter](artifacts/screenshots/01-login.png?v=gold-3d-20261210) | ![Golden registration page](artifacts/screenshots/10-registration.png?v=gold-3d-20261210) |

| Daily report | Month-to-date report |
| --- | --- |
| ![Daily report with four synthetic readings](artifacts/screenshots/17-daily-report.png?v=gold-3d-20261210) | ![Month-to-date glucose summary](artifacts/screenshots/16-month-to-date.png?v=gold-3d-20261210) |

| Previous calendar month | Reading journal |
| --- | --- |
| ![Previous-month summary and populated chart](artifacts/screenshots/03-previous-month.png?v=gold-3d-20261210) | ![Populated reading journal](artifacts/screenshots/11-reading-journal.png?v=gold-3d-20261210) |

| Add reading | Edit reading |
| --- | --- |
| ![Add reading modal with golden controls](artifacts/screenshots/12-add-reading.png?v=gold-3d-20261210) | ![Edit reading modal with an existing synthetic value](artifacts/screenshots/13-edit-reading.png?v=gold-3d-20261210) |

| Validation | Delete confirmation |
| --- | --- |
| ![Four-reading validation error preserved in red](artifacts/screenshots/04-validation.png?v=gold-3d-20261210) | ![Delete confirmation with red destructive control](artifacts/screenshots/14-delete-confirmation.png?v=gold-3d-20261210) |

| Sign-out confirmation | Dark mode |
| --- | --- |
| ![Golden sign-out confirmation](artifacts/screenshots/08-signout-confirmation.png?v=gold-3d-20261210) | ![Golden 3D dashboard in midnight navy dark mode](artifacts/screenshots/07-dark-dashboard.png?v=gold-3d-20261210) |

| Mobile patient | Mobile doctor |
| --- | --- |
| ![Responsive golden patient dashboard](artifacts/screenshots/05-mobile.png?v=gold-3d-20261210) | ![Dark mobile doctor reports](artifacts/screenshots/09-mobile-doctor-dark.png?v=gold-3d-20261210) |

| Doctor reports | Active animated 3D dashboard |
| --- | --- |
| ![Assigned-patient doctor report with no editing controls](artifacts/screenshots/06-doctor.png?v=gold-3d-20261210) | ![Still of the active golden animation and reflective meter](artifacts/screenshots/15-golden-3d-dashboard.png?v=gold-3d-20261210) |

Reproduce the gallery inside Docker:

```sh
docker compose --profile test run --build --name sweety-gallery test sh /workspace/scripts/gallery.sh
docker cp sweety-gallery:/workspace/artifacts/screenshots/. artifacts/screenshots/
docker rm sweety-gallery
docker compose --profile test stop postgres-test
```

The gallery test uses the isolated test database. It opens edit/delete dialogs without saving or deleting demo readings. Never run test setup against the development database.

## Notes: assumptions and improvements

- The assessment deployment uses the India calendar (Asia/Kolkata), including between midnight and 05:29 IST. Date-only readings are preserved unchanged; per-patient timezone preferences remain a future enhancement.
- Input slots, integer limits, report definitions, and error messages follow the supplied original assessment. Notes are an optional usability addition.
- Passwords require at least ten characters. JWTs expire after one day. Logout clears the cookie and increments a database session version, immediately revoking all existing JWTs for that account. Login is required again on other devices.
- Doctor provisioning/assignment is administrative and demonstrated through the seed. With more time, add an audited administrator interface and assignment revocation controls.
- Production work would add HTTPS/static hosting, managed secrets, least-privilege migration/runtime database accounts, account recovery, audited access, backup/restore verification, broader accessibility coverage, and dependency updates through CI.
- Redis and BullMQ remain optional and independently recoverable. This is an assessment/demo application, not a clinical decision system.

## Sweety 2.0 interface

Current screenshots, implementation notes and verification results are recorded in [docs/UI_REDESIGN.md](docs/UI_REDESIGN.md).

The redesigned frontend keeps the existing API, validation and report definitions. It adds a sculpted healthcare illustration, animated report statistics, selected-day slot actions, a collapsible desktop rail, an accessible mobile drawer, and light/dark themes. The theme follows the system initially and stores an explicit choice locally; it stores no authentication token or reading data.

The current finish uses bright yellow gold (`#FFD700` / `#FFDF00`), reflective highlights and bronze shadows over emerald and midnight navy. Primary controls have layered metallic depth and a sweeping shine; navigation, tabs, icons and progress rings share the gold accents. The 3D meter has polished gold trim with a locally generated studio reflection environment. Floating particles and twinkling stars pause while the illustration is hidden; reduced-motion preferences disable decorative animation. Dark lettering on gold and deeper gold text on light surfaces preserve readable contrast. Blood drops, errors and destructive controls retain their red colors.

Sign out always opens a confirmation for both roles. Cancel/Escape preserves the session; only **Yes, sign out** calls the logout endpoint. While that request runs, repeat submissions and dismissal are blocked. Errors remain in the dialog and allow retry. Native dialogs provide modal semantics, with focus trapping, restoration, backdrop blur and opening/closing transitions.

The meter and blood drop use custom Three.js geometry through React Three Fiber; no external models, HDR files or remote fonts are fetched. The scene is lazy loaded only when visible and WebGL2 is available. Rendering is capped at 30 invalidations per second, uses device pixel ratio up to 1.5, and stops animation while hidden/off-screen or with reduced motion. A static SVG fallback preserves the layout without WebGL. The illustration never displays a fabricated glucose value.

Reduced-motion behavior follows [Motion's accessibility guidance](https://motion.dev/docs/react-accessibility); the scene uses [React Three Fiber demand rendering](https://r3f.docs.pmnd.rs/advanced/scaling-performance). Charts use theme tokens; report calculations and date ranges remain server-owned. The selected day's progress/slots use the daily API even when another report period is selected.
