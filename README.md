# CareerOS

Track applications, deadlines and interviews, find openings, prepare resumes and save mail drafts. Anyone with an email address can sign up and sign in. Every account gets a private, empty workspace with the same permissions.

## Run locally

Run from the repository root with GNU Make and Docker Compose v2.32+. The first build downloads dependencies inside Docker.

```sh
make up
```

Open [CareerOS](http://localhost:3000), enter an email, open [Mailpit](http://localhost:8025) and follow the link. Confirm the displayed address. All local emails go to Mailpit, including reminders. Use localhost consistently. To change ports, copy [.env.example](.env.example) to `.env`.

| Service | Address | Purpose |
| --- | --- | --- |
| [web](apps/web) | localhost:3000 | Next.js App Router, React Hook Form, Tailwind CSS |
| [server](apps/server) | localhost:8080 | Axum API, file access, openings and reminder worker |
| postgres | postgres:5432 | Users, hashed credentials, workspace revisions, document index, reminder queue |
| seaweedfs | seaweedfs:8333 | Private document and attachment bytes |
| redis | redis:6379 | Request limits and ten-minute openings cache |
| mailpit | localhost:8025 | Local test inbox, SMTP on mailpit:1025 |

Only web, server and the inbox publish ports, all on loopback. `make up` starts the stack in the background with live web source mounts. Use `make watch` for foreground development with automatic Rust restarts and dependency rebuilds. Without Make, run `docker compose up --build --watch`.

```sh
make help
make ps
make logs SERVICE=web
make down
```

Omit `SERVICE` to follow all logs. `make down` preserves the PostgreSQL and SeaweedFS volumes. Dependency installs and compiler output stay inside Docker.

## How it works

- [App Router](apps/web/src/app) serves sign-in at `/` and six main sections under one [workspace layout](apps/web/src/app/%28workspace%29/layout.jsx). Open `/applications`, `/suggestions`, `/calendar`, `/mail`, `/resumes` or `/settings` directly. Next.js links preserve the session and pending changes between pages. [Inter](apps/web/src/app/fonts/OFL.txt) is bundled by [next/font/local](https://nextjs.org/docs/app/getting-started/fonts) with no external font requests.
- The [server image](apps/server/Dockerfile) compiles for Alpine musl with a locked dependency graph. Its production stage runs only the release binary as UID 10001. The development image includes Cargo and the toolchain.

- [Web features](apps/web/src/features) share [components](apps/web/src/components) and a [session-bound API client](apps/web/src/lib/api.js). The PWA caches the public shell and static assets. Private records come from the server. Pending edits live in tab memory and retry online. Wait for **Saved** before closing. AI credentials stay in memory.
- [Account access](apps/server/src/auth.rs) uses a single-use 15-minute email link and an explicit confirmation. A verified account gets an HttpOnly session for 14 days. Signing out revokes that session. Private requests require the configured web origin, cookie and matching tab session ID. Rate limits apply to sign-in requests, file transfers, saves and lookups.
- [Storage](apps/server/src/storage.rs) keeps one versioned PostgreSQL JSONB workspace per account. SQLx runs [migrations](apps/server/migrations) on startup. Writes carry a revision and unique change ID. Stale edits produce a conflict. Copy any edits you want to keep before discarding unsynced changes. Refresh to load another device’s edits.
- Create a resume or CV at `/resumes/new`. Each saved document opens at `/resumes/[id]`. Editable resume JSON lives in PostgreSQL. Uploads and saved draft attachments use account-scoped SeaweedFS keys. Each upload and workspace request is limited to 5 MiB. Each account can hold 250 MiB across 500 objects, including removed files during their seven-day grace period.
- [Reminders](apps/server/src/reminders.rs) are scheduled in the same transaction as event edits. The server processes due rows in the background, one at a time, with retries. Calendar times use the saved time zone. Email goes to the verified account. Set a lead time per event or disable reminders in Settings. Recruiter drafts still require manual sending.

## Tests

With the dev stack running, use `docker compose exec -T web node tests/next-styles.js` to check the page and its linked CSS. This catches HTTP 500 errors and missing Tailwind styles. The disposable test suite runs this check against both the Next.js development server and production build.

For a running development stack use `docker compose exec web npm test` and `docker compose exec server cargo test --frozen`. The [readiness check](http://localhost:8080/readyz) returns HTTP 204 when storage and Redis respond.

For a complete check, stop the dev stack first on a memory-constrained machine and run `make test`. It builds a separate, disposable project without published ports, runs unit tests, builds Next.js and tests real Mailpit links, replay rejection, two-account isolation, revisions, sign-out, uploads and reminders. Cleanup targets only the test project. Docker can retain build cache.

Optional `make test-ui` runs one Chromium browser after the build. It expects an existing `mcr.microsoft.com/playwright:v1.66.1-noble` image or an equivalent matching tag in `PLAYWRIGHT_IMAGE`. Pulls are disabled for the browser. The runner installs its pinned npm package inside the disposable container.

Run `make test-ui TEST_SERVER_TARGET=production` to exercise the release binary against disposable storage. This skips the Rust unit tests because the runtime image has no compiler.

## Deployment

See [production setup](docs/DEPLOYMENT.md) for Vercel, Cloudflare Tunnel, Traefik, Resend and existing Postgres and SeaweedFS services. See the [user guide](docs/USAGE.md) for workflows.
