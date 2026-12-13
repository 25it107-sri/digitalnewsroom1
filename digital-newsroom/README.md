# Digital Newsroom & Public News Reader

UC-11 Digital Newsroom Editorial Workflow & Publishing Platform.

A full-stack editorial system covering the whole life of a story: commissioning,
drafting, sub-editing, section review, legal clearance, final approval,
scheduling, publication, correction and unpublishing — with an audit trail
behind every step. The public reader and authenticated newsroom are separate
experiences served by one React frontend and backed by the same Express API and
PostgreSQL database.

---

## Stack

| Layer | Technology |
|---|---|
| Combined frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide, TipTap, Recharts, DOMPurify |
| Backend | Node.js, Express 4, TypeScript, Zod |
| Database | PostgreSQL 14+ with Prisma ORM |
| Auth | JWT bearer tokens, bcrypt hashing, role-based access control |
| Jobs | In-process scheduler for timed publication and stale-lock sweeping |
| Media | Local disk in development, Cloudinary-ready in production |
| Tests | Vitest |

---

## Running it locally

### Prerequisites

- Node.js 20 or newer
- PostgreSQL 14 or newer, locally or through Docker Compose
- npm

### 1. Database

```bash
docker compose up -d db
```

The existing `backend/.env` is used by the API and Prisma. For a fresh copy,
copy `backend/.env.example` to `backend/.env` and configure `DATABASE_URL`,
`JWT_SECRET`, and `PUBLIC_SITE_URL` for that environment. Do not create a
separate database for the public reader.

### 2. Backend

```bash
cd backend
npm install
npm run setup                 # generate + migrate + seed, in one step
npm run dev                   # http://localhost:4000
```

`npm run setup` is the three Prisma steps together. To run them separately:

```bash
npm run prisma:generate
npm run prisma:migrate        # creates the schema
npm run seed                  # demo users, sections, stories, media, stats
```

At any point, `npm run doctor` checks the environment, the Prisma client, the
database connection, the migrations and the seed, and prints the command that
fixes whatever is missing.

### 3. Combined reader and newsroom frontend

```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

The public reader is served at `/`; the authenticated newsroom is at
`/newsroom` (including `/newsroom/login`). Both use this one frontend server
and the same Express API/database. Vite proxies `/api`, `/uploads`,
`/robots.txt`, and `/sitemap.xml`; no frontend environment file is needed in
development.

### Deploy to Render

The repository-root `render.yaml` deploys the combined React frontend and
Express API as one free web service with a free PostgreSQL database. The
backend build generates Prisma Client, builds the frontend and API, then applies
committed migrations with `prisma migrate deploy`. Render injects the database
connection string and generates `JWT_SECRET`; do not commit local `.env` files
or production secrets. The build explicitly installs development dependencies
because TypeScript, Vite and the React type declarations are required while
building even though the service runs with `NODE_ENV=production`.

The service serves the frontend at `/` and `/newsroom` and the API under `/api`,
so the frontend uses same-origin relative URLs. Render's `RENDER_EXTERNAL_URL`
is used for canonical public article links; set `PUBLIC_SITE_URL` in the
dashboard if you use a custom domain. The free service's local upload directory
is ephemeral; use Cloudinary for media that must persist across deploys.

### Deploy separately to SnapDeploy, Vercel and Neon

Deploy `digital-newsroom/backend` on SnapDeploy with build command
`npm ci --include=dev && npm run prisma:generate && npm run build` and start
command `npm start`. Startup runs `prisma migrate deploy` before the API
listens. Set `DATABASE_URL` to Neon’s direct (non-pooled) connection string,
`JWT_SECRET` to a long random value, and `FRONTEND_URL` to the exact Vercel
origin, such as `https://your-site.vercel.app`. `PUBLIC_SITE_URL` can also be
set to that origin for canonical article links.

Deploy `digital-newsroom/frontend` on Vercel with output directory `dist`.
Set `VITE_API_URL` to the SnapDeploy backend origin, without a trailing slash
or `/api`; the client appends `/api`. `vercel.json` installs development
dependencies for the TypeScript/Vite build and rewrites React Router paths to
the SPA entry point.

The backend allows `FRONTEND_URL` and any legacy `CORS_ORIGIN` values for
cross-origin HTTP requests. Notifications currently use polling; this project
does not implement a WebSocket endpoint or handshake to configure.

### 4. Sign in to the newsroom

All demo accounts use the password **`Newsroom@2026`**.

| Email | Role |
|---|---|
| `reporter@newsroom.test` | Reporter (National) |
| `reporter2@newsroom.test` | Reporter (Business) |
| `subeditor@newsroom.test` | Sub-editor |
| `sectioneditor@newsroom.test` | Section editor |
| `legal@newsroom.test` | Legal reviewer |
| `eic@newsroom.test` | Editor-in-chief |
| `admin@newsroom.test` | Administrator |

Each role lands on the screen it actually works from — the reporter on their
stories, the sub-editor on the sub-editing queue, the Editor-in-Chief on final
approval.

### 5. Tests and production builds

```bash
cd backend
npm test
npm run build

cd ../frontend
npm run build

cd ../reader
npm install
npm test
```

Backend tests cover the state machine, role permissions, self-approval,
embargo, media rights, correction notes, version diffs and public article
eligibility. The reader tests its path and pagination helpers; its production
build is included in the combined `frontend` build.

---

## The editorial workflow

```
  Draft ──► Sub-edit ──► Section review ──┬─► Legal review ──┐
                                          │                  │
                                          └──────────────────┴─► Final approval
                                                                      │
                                                        ┌─────────────┴─────────────┐
                                                        ▼                           ▼
                                                   Scheduled ───────────────────► Published
                                                                                    │
                                                                      Correction ◄──┴──► Unpublished
```

A section editor may return a story to subs, return it to the reporter, or kill
it. Killed stories remain on file; only the Editor-in-Chief can reopen one.

Breaking news takes a shorter route — rapid check, authorised approval, legal
check if the story is flagged, publish — and every fast-tracked publication
raises a post-publication review task for the section editor.

---

## Where the business rules live

All twelve rules are enforced on the server. The UI hides buttons it knows will
be refused, but hiding is never the control.

| # | Rule | Enforced in |
|---|---|---|
| 1 | Reporters cannot approve their own stories | `services/state-machine.ts` → `isSelfApproval`, applied in `transition()` |
| 2 | One editor at a time | `services/locks.ts` → `acquireLock`, `assertHoldsLock` |
| 3 | Locks expire after 10 quiet minutes | `services/locks.ts` → `releaseStaleLocks`, swept by the scheduler |
| 4 | Legal-sensitive stories need legal clearance | `services/workflow.ts` → `hasLegalClearance`, checked in `transition()` and `assertPublishable()` |
| 5 | Embargoes cannot be broken | `state-machine.ts` → `embargoBlocks`, checked on schedule and on publish |
| 6 | Published URLs never change | `transition()` mints `publishedUrl` once and never rewrites it |
| 7 | Killed stories need EIC reopening | `TRANSITIONS.KILLED` plus the role check in `transition()` |
| 8 | Material corrections need a public note | `state-machine.ts` → `needsPublicNote`, enforced in `correction.routes.ts` |
| 9 | Expired media rights block insertion | `assertMediaUsable()` on attach, `assertPublishable()` on publish |
| 10 | Unpublishing needs EIC, a reason and an audit entry | `correction.routes.ts` → `/corrections/:id/unpublish` |
| 11 | Breaking publication raises a review task | `transition()` creates a `ReviewTask` on publish when `isBreaking` |
| 12 | Every editorial action is audited | `lib/audit.ts` → `recordAudit`, called from every mutating route |

---

## Data model

Prisma models with foreign keys, indexes and constraints:

`Role`, `User`, `Section`, `Assignment`, `Story`, `StoryVersion`, `StoryLock`,
`WorkflowState`, `Comment`, `Approval`, `LegalReview`, `Tag`, `MediaAsset`,
`UsageRight`, `PublishSchedule`, `Correction`, `ReviewTask`, `PageViewStat`,
`AuditLog`, `Notification`.

Notable constraints:

- `StoryVersion` is unique on `(storyId, versionNumber)` — versions are append-only.
- `StoryLock.storyId` is unique, so the single-editor rule is a database constraint, not just application logic.
- `Story.publishedUrl` is unique and written once.
- `PageViewStat` is unique on `(storyId, day)`, so view counting is idempotent.
- `UsageRight.expiresAt` is indexed, because the rights check runs on every media listing.

---

## API

Editorial routes are under `/api` and require `Authorization: Bearer <token>`
except `POST /auth/login` and `GET /health`. Public reader routes are grouped
under `/api/public` and intentionally do not use newsroom credentials.

### Public reader API

All article listing and lookup endpoints return published content only. Their
database predicates require `status = PUBLISHED`, a `publishedAt` timestamp
that has passed, no `unpublishedAt`, an expired-or-absent embargo, and legal
clearance for legally sensitive stories. Responses use an explicit public
projection: internal legal notes, workflow state, approvals, comments,
correction internal notes, and private media-right notes are not returned.
Expired featured images are omitted. Missing or ineligible article lookups
return `404`.

```text
GET  /api/public/articles?page=1&limit=12&section=&tag=
GET  /api/public/articles/:slug
GET  /api/public/sections
GET  /api/public/sections/:slug/articles?page=1&limit=12
GET  /api/public/search?q=...&section=&tag=&page=1&limit=12
GET  /api/public/tags
GET  /api/public/tags/:slug/articles?page=1&limit=12
GET  /api/public/breaking-news?page=1&limit=12
GET  /api/public/popular?page=1&limit=12
GET  /api/public/articles/:id/related?page=1&limit=3
POST /api/public/articles/:id/views
GET  /robots.txt
GET  /sitemap.xml
```

Search uses PostgreSQL full-text search across article text, section names and
tags; a GIN index is installed by the `20261212212200_public_article_search`
Prisma migration. The `section` and `tag` search parameters filter results by
their public slugs. Popular stories are ranked by the existing `PageViewStat`
totals from the last 30 days.

The public analytics endpoint accepts only eligible published article IDs and
increments the existing `PageViewStat` daily counter. Repeated views from the
same client/article within 30 seconds are deduplicated in the API process.
Public responses are cached for at most 60 seconds; publication/workflow transitions, corrections,
legal decisions, story edits, section changes and media-right changes
invalidate the reader cache. Permanent slugs and the existing `publishedUrl`
remain managed by the newsroom publishing workflow.

For production, deploy the combined `frontend` build as one site: reader routes
live at `/`, and newsroom routes live under `/newsroom`. Reverse-proxy
`/api`, `/uploads`, `/robots.txt`, and `/sitemap.xml` to the existing backend.
Set `PUBLIC_SITE_URL` to the reader's canonical origin in the backend's
existing environment configuration.

### Auth
```
POST   /auth/login              { email, password } → { token, user }
POST   /auth/logout
GET    /auth/me
```

### Stories
```
GET    /stories?queue=|status=|sectionId=|breaking=|search=
GET    /stories/:id
POST   /stories
PATCH  /stories/:id?silent=true          autosave target
POST   /stories/:id/transition           { to, note }
POST   /stories/:id/fast-track
POST   /stories/:id/breaking             { isBreaking }
GET    /stories/:id/lock
POST   /stories/:id/lock
POST   /stories/:id/lock/heartbeat
DELETE /stories/:id/lock?force=true
GET    /stories/:id/versions
GET    /stories/:id/versions/compare?from=&to=
POST   /stories/:id/versions/:number/restore
POST   /stories/:id/comments             { body, stage }
```

### Workflow and publishing
```
GET    /legal/queue
POST   /legal/:storyId/decision          { decision, note }
GET    /schedules
POST   /schedules                        { storyId, publishAt }
DELETE /schedules/:id
POST   /schedules/run                    manual scheduler tick
GET    /corrections
POST   /corrections/:storyId             { severity, publicNote, internalNote }
POST   /corrections/:storyId/unpublish   { reason }
```

### Everything else
```
GET    /dashboard                        role-aware summary payload
GET    /assignments  POST /assignments  PATCH /assignments/:id
GET    /sections     POST /sections     PATCH /sections/:id
GET    /users        POST /users        PATCH /users/:id
GET    /media        POST /media        PATCH /media/:id
POST   /media/:id/attach/:storyId
GET    /analytics/overview
POST   /analytics/view/:storyId
GET    /audit-logs?entityType=&entityId=&action=
GET    /notifications   POST /notifications/read
```

Errors come back as `{ error, code?, fields? }`. Validation failures carry
`fields` keyed by input name.

---

## Pages

Login · Dashboard · Story planning (table and Kanban) · Assignments · My stories ·
Story editor · Sub-editing queue · Section review queue · Legal review queue ·
Final approval queue · Breaking news · Scheduled stories · Media library ·
Version history · Corrections · Analytics · Users · Sections · Settings

---

## Notes on a few decisions

**Autosave and versions are separate.** The editor saves every 15 seconds with
`?silent=true`, which writes content and renews the lock without creating a
version. A version is written on explicit save, on every workflow transition,
on restore and on publication. Otherwise the history would be unreadable.

**Locks are advisory but checked.** `assertHoldsLock` runs before every content
write, so a client that ignores the lock still cannot overwrite another
editor's work. The unique constraint on the lock row is the backstop.

**The scheduler shares the publish gate.** `runSchedulerTick` calls the same
`assertPublishable` the publish button calls, so a story whose legal clearance
was withdrawn between scheduling and firing fails the job rather than going
out. Failed jobs record the reason instead of retrying forever.

**Notifications poll.** A 20-second poll on a small payload avoids running a
socket server for a newsroom-sized user count. Swapping in WebSockets means
replacing one `setInterval` in `components/Layout.tsx`.

---

## Troubleshooting

Run `npm run doctor` in `backend/` first — it names the failing step. The API
also reports its own state at `http://localhost:4000/api/health`.

**"Cannot reach the newsroom API on http://localhost:4000"**
The backend is not running. Start it with `npm run dev` in `backend/`. If it
exits immediately, read its output: it now prints the reason and the fix.

Earlier versions showed a bare **"Internal Server Error"** here instead. That
message came from the Vite dev proxy, not from the API: when the backend is
down the proxy answers with an empty `text/plain` 500, the browser cannot parse
it as JSON, and the old client fell back to printing the HTTP status line. The
proxy now returns a JSON explanation and the client reports it, so a stopped
backend says so plainly.

**"The Prisma client has not been generated"**
Run `npm run prisma:generate`. This is the usual reason the backend exits at
startup on a fresh checkout — `new PrismaClient()` throws when the client is
missing. The server now survives it, stays up, and answers `503` with this
message rather than dying before it can listen.

**"The database tables are missing"**
Run `npm run prisma:migrate`, then `npm run seed`.

**"Cannot reach the database"**
Start PostgreSQL (`docker compose up -d db`) and check `DATABASE_URL` in
`backend/.env`.

**Sign-in says the email and password do not match**
All seeded accounts use `Newsroom@2026`. If no account works, the seed has not
run: `npm run seed`. A failed sign-in now stays on the login page and shows the
reason; it previously redirected and claimed the session had expired.

**Port 4000 already in use**
The backend reports this and exits. Free the port, or set `PORT` in
`backend/.env` and `VITE_API_TARGET` for the frontend.

---

## Production checklist

- Set a long random `JWT_SECRET` and a real `PUBLIC_SITE_URL`.
- Switch `MEDIA_DRIVER` to `cloudinary` and supply the three credentials.
- Put the API behind HTTPS and set `CORS_ORIGIN` to the real frontend origin.
- Add rate limiting on `/auth/login`.
- Move the scheduler out of process (BullMQ or a cron worker) once more than one
  API instance runs, so a job cannot fire twice.
