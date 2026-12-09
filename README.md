# Sweety

A private glucose journal with a React/Vite/Tailwind frontend, Express API, PostgreSQL, and optional Redis/BullMQ reminders. All dependency installation, application commands, builds, migrations, seed scripts, and tests run inside Docker. No host Node.js, npm, database, or Redis installation is needed.

**Assessment scope:** Only the Docker-first request was supplied. The referenced original Kenpath assessment and master prompt were not present. Until those are supplied, the implemented three report types are **daily, weekly, and monthly** summaries. This is a documented assumption, not verified assessment compliance.

## Fresh machine

Prerequisites: Docker with Docker Compose v2.32+ (Docker Desktop using Linux containers on Windows), a browser, and a copy of this repository. Git is needed only if cloning or making commits. Verify the engine first:

```powershell
docker --version
docker compose version
docker info
```

On Windows, create `.env` with independent random local credentials using the container-based helper:

```powershell
.\scripts\init-env.ps1
```

It refuses to overwrite an existing `.env`. If your administrator restricts PowerShell scripts, do not change execution policies: copy `.env.example` to `.env` in your editor instead. On any platform, you can generate independent random values inside a container and paste them as `POSTGRES_PASSWORD`, `JWT_SECRET`, and `DEMO_PASSWORD`:

```powershell
docker run --rm node:24.11.1-bookworm-slim node -e 'console.log(require(\"node:crypto\").randomBytes(24).toString(\"hex\"))'
```

The example above escapes quotes for Windows PowerShell 5.1; in bash or PowerShell 7's standard native-argument mode remove the backslashes. Run the command separately for each value. `JWT_SECRET` must be at least 32 characters. Choose a demo password between 10 and 72 UTF-8 bytes. The demo email defaults to `demo@sweety.example`. `.env` is ignored by Git and excluded from build contexts. Never paste real credentials into tracked files.

Start the complete core app:

```powershell
docker compose up --build -d
docker compose ps
```

- Frontend: <http://localhost:5173>
- Backend health: <http://localhost:5000/api/health>
- Proxied health, through Vite: <http://localhost:5173/api/health>

Create an account in the browser, or seed the synthetic demo account:

```powershell
docker compose exec backend npm run seed
```

Sign in with `DEMO_EMAIL` and `DEMO_PASSWORD` from your local `.env`. Seeding creates 56 synthetic readings over the preceding 14 days. Repeating it does not duplicate sample rows or overwrite an existing account password. It uses a transaction and an advisory lock. Seeds are deliberate, never automatic at startup.

The API runs migrations automatically before starting. Migrations are numbered SQL files, applied once in an advisory-locked transaction and tracked in `schema_migrations`. Run them explicitly with:

```powershell
docker compose exec backend npm run migrate
```

## Development and operations

```powershell
# Sync source changes and reload running development containers (leave running).
docker compose watch

# Inspect logs.
docker compose logs -f frontend backend

# Rebuild after changes to images or dependencies.
docker compose up --build -d

# Stop containers while retaining them and all data.
docker compose stop

# Start stopped containers.
docker compose start

# Remove this project's containers and networks; retain data volumes.
docker compose down

# Container-only code checks.
docker compose exec backend npm run lint
docker compose exec frontend npm run lint
```

Source is copied into images, then **Compose Watch** syncs edited source into running containers. This works without host bind mounts, including Windows network-share workspaces that Docker Desktop cannot mount. Frontend changes use Vite HMR; backend changes restart the process and rerun migrations. Run `docker compose watch` in a second terminal for development. A basic detached startup does not itself watch your source files. On network filesystems that do not emit change events, rebuild with `docker compose up --build -d` after editing or use a local checkout.

Dependencies are installed inside images and named `node_modules` volumes. Startup reruns `npm ci` against the image lockfile so recreating a container after a dependency change cannot silently keep stale dependencies. Package changes require regenerating the lockfile inside a container and rebuilding. One way without any host dependency installation is to copy `package.json` into a temporary Node container, run `npm install --package-lock-only --ignore-scripts` there, and copy the lockfile back with `docker cp`. Never run host npm commands.

Application containers run as the unprivileged `node` user. Docker init forwards termination signals; the API drains HTTP requests and closes database/cache connections on SIGTERM/SIGINT. The worker closes its queue and database connections. PostgreSQL and Redis have no published host ports. HTTP ports bind only to `127.0.0.1`.

`FRONTEND_PORT` and `BACKEND_PORT` may be changed in `.env` if ports are occupied. Vite proxies `/api` requests to `http://backend:5000` on the container network. Containers connect to `postgres`, `postgres-test`, and `redis`, never to host `localhost`. Health checks gate API and frontend startup on database/API readiness.

## Data and reports

Registration/login use bcrypt password hashes and a one-day JWT in an HttpOnly, SameSite=Strict cookie. Every reading and report query is scoped to the authenticated user. Cross-origin write requests are rejected. Production-mode cookies require HTTPS (`NODE_ENV=production`). The supplied Compose application is a local development deployment.

Readings accept a glucose value of 20–600 mg/dL (up to two decimal places), timestamp, context (`fasting`, `before_meal`, `after_meal`, `bedtime`, or `other`), and optional notes up to 500 characters. This numeric range is an input constraint, not clinical advice. Future readings are rejected, allowing one minute of clock skew. The UI uses local timestamps for entry and display; report boundaries and inclusive date filters use UTC. Lists are paginated and date-filterable.

All reports contain count, arithmetic mean rounded to two decimal places, minimum, maximum, and a daily-average series. Daily reports cover the selected UTC day. Weekly reports start Monday and end before the following Monday. Monthly reports cover the calendar month. The date selects a containing period; the end timestamp is exclusive. Missing-day points are omitted. Empty reports return a zero count and null average/min/max.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Database readiness and optional cache status |
| `POST /api/auth/register` | `{name,email,password}` |
| `POST /api/auth/login` | `{email,password}` |
| `POST /api/auth/logout` | Clear session cookie |
| `GET /api/auth/me` | Signed-in user |
| `GET /api/readings?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=50&offset=0` | List own readings; max limit 100 |
| `POST /api/readings` | `{value,measuredAt,context,notes?}`; timestamp in ISO 8601 with timezone |
| `GET /api/readings/:id` | Read own entry |
| `PUT /api/readings/:id` | Replace own entry with the same payload as create |
| `DELETE /api/readings/:id` | Delete own entry |
| `GET /api/reports/daily?date=YYYY-MM-DD` | Daily summary |
| `GET /api/reports/weekly?date=YYYY-MM-DD` | Weekly summary |
| `GET /api/reports/monthly?date=YYYY-MM-DD` | Monthly summary |

## Automated tests and production build

```powershell
docker compose --profile test run --build --rm test
```

The `test` image runs migrations twice, backend integration tests, backend and frontend lint, frontend unit/component tests, demo seeding twice, a production frontend build, then headless Chromium tests against that production build and a test API. The browser test exercises registration, login/logout, CRUD, all report selectors, account isolation, and mobile layout. API integration tests verify authentication, validation, exact report calculations, period boundaries, pagination, mutation versions, and cross-user isolation.

`postgres-test` and the runner share a **separate test-only network and named database volume**. The test process refuses destructive setup unless its environment is exactly `NODE_ENV=test`, `PGHOST=postgres-test`, and `PGDATABASE=sweety_test`. It truncates only test users/readings. The development database is not connected to the test network. Test results are available in runner logs. To preserve failed browser traces, omit `--rm`, then copy `/workspace/client/test-results` from that stopped runner using `docker cp`.

Run only the frontend production build:

```powershell
docker compose exec frontend npm run build
# Or build the standalone production-build image stage:
docker build --target production-build -t sweety-client-build ./client
```

## Optional Redis and BullMQ

Set `REDIS_ENABLED=true` in `.env`, then:

```powershell
docker compose --profile bonus up --build -d
docker compose logs -f worker redis
```

Redis caches reports for five minutes. Cache keys include the user and a report version incremented in the same database transaction as each reading mutation, so stale keys become unreachable even if Redis is down during the mutation. Old keys expire. When Redis is disabled or unreachable the API computes reports from PostgreSQL. Health stays green if the database is available. The bonus profile controls creation of Redis and the worker; `REDIS_ENABLED` controls whether the core API attempts cache access. The flag is explicit because Compose profiles do not inject environment settings into other services.

The BullMQ worker logs one reminder per user with fewer than four readings in the current UTC day at 20:00 UTC. It logs user IDs, not emails or glucose values, and sends no external messages. Scheduling is idempotent via `upsertJobScheduler`. To enqueue an immediate check for verification:

```powershell
docker compose --profile bonus run --rm -e REMINDER_RUN_ONCE=true worker
```

That command also runs a worker and remains attached; stop it with Ctrl+C after observing the completed job (or see the normal worker logs if the existing worker processes the job). To return to core only, set `REDIS_ENABLED=false`, stop the optional services with `docker compose --profile bonus stop worker redis`, then `docker compose up -d` to recreate the API with the new flag.

## Persistence and troubleshooting

- `sweety_postgres_data` persists the development database through container restarts, recreation, rebuilding, and `docker compose down`. Test data and Redis have their own volumes. **Do not run `docker compose down -v`** unless you deliberately intend to destroy this project's stored data. No project scripts delete database volumes.
- Changing `POSTGRES_PASSWORD`, `POSTGRES_USER`, or `POSTGRES_DB` in `.env` does not change an already-initialized PostgreSQL volume. Keep the original values or deliberately administer the database; rebuilding does not reset it.
- If `docker info` fails, start Docker Desktop, select Linux containers, and wait for the engine. Resolve Docker permissions through your administrator; do not bypass Windows security policies.
- If Docker cannot bind-mount a mapped drive, use the supplied Compose Watch configuration; it does not bind-mount source. For unreliable network-share file events, use a local source copy or rebuild after edits.
- For a port conflict, change the appropriate `.env` port and recreate containers. Open the frontend through `localhost`, matching `APP_ORIGIN`; accessing through an alternate hostname may cause origin rejection.
- For database or API startup failures, inspect `docker compose logs postgres backend` and `docker compose ps`. Empty required environment values are rejected by Compose; short JWT secrets are rejected by the API.
- If image or npm downloads fail, check Docker Desktop proxy/network access to Docker Hub, npm, Debian, and Playwright's browser distribution. Retry the build after connectivity is restored.
- On constrained Docker Desktop installations, allow enough memory/disk for Chromium and image builds. The test service installs its browser and OS dependencies in the image, never on the host.

## Container architecture

```mermaid
flowchart LR
  Browser[Browser] -->|localhost:5173| Frontend[frontend: Vite / React / Tailwind]
  Browser -->|localhost:5000/api/health| Backend[backend: Express / Node 24]
  subgraph Core_network[Compose default network]
    Frontend -->|/api proxy: backend:5000| Backend
    Backend -->|postgres:5432| Postgres[(PostgreSQL 17)]
    Backend -. optional cache .-> Redis[(Redis 7: bonus profile)]
    Worker[BullMQ worker: bonus profile] --> Redis
    Worker --> Postgres
  end
  Postgres --> Data[(postgres_data volume)]
  subgraph Test_network[Isolated test network: test profile]
    Test[Runner: Node tests / Vitest / Chromium] --> TestDB[(postgres-test:5432)]
  end
  TestDB --> TestData[(postgres_test_data volume)]
```

Pinned image tags and npm lockfiles make builds repeatable. Maintain these pins with reviewed updates. Node's LTS schedule is documented by [Node.js](https://nodejs.org/en/about/previous-releases); reminder scheduling follows the [BullMQ job scheduler documentation](https://docs.bullmq.io/guide/job-schedulers/).
