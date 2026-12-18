# DevFlow — Acceptance Criteria

All **`[v1.0]`** criteria below are mandatory release gates for the v1.0 MVP. **`[v1.1]`** criteria are grouped separately at the end for the v1.1 release.

---

## 1. Authentication, RBAC, Security & PWA Shell (`[v1.0]`)

### AC-AUTH-01: Registration, Sign In & Duplicate Validation
- **Given** an unauthenticated visitor on `/register`,
- **When** they submit a valid name, unique `@username`, unique email, and strong password (`ALLOW_PUBLIC_SIGNUP=true`),
- **Then** `POST /api/v1/auth/register` hashes the password, persists the user in PGlite, sets an `httpOnly` `SameSite=Lax` auth cookie, and redirects to `/dashboard` (`201 Created`).
- **And When** an existing email or `@username` is submitted, **Then** the API returns `409 Conflict` with an inline field error.
- **And When** an existing user submits valid credentials to `POST /api/v1/auth/login`, **Then** it returns `200 OK` and sets the auth cookie; invalid credentials return `401 Unauthorized` without revealing which field failed.

### AC-AUTH-02: Sign Out, Token Revocation & CSRF Protection
- **Given** a signed-in user with an active JWT cookie,
- **When** they trigger Sign Out (`POST /api/v1/auth/logout`),
- **Then** the server increments `users.token_version`, clears the cookie, and any subsequent request replaying the previous JWT cookie is rejected with `401 Unauthorized`.
- **And When** a mutating `/api/v1/*` cookie-authenticated request (excluding `/api/v1/webhooks/*`) arrives from a disallowed `Origin`/`Referer`, **Then** the server rejects it with `403 Forbidden`.

### AC-AUTH-03: Granular RBAC Enforcement (`Owner/Admin`, `Member`, `Viewer`)
- **Given** a `Viewer` and a `Member` on Project A, and neither on Project B,
- **When** the `Viewer` requests `POST /api/v1/projects/A/tasks`, OR the `Member` requests `DELETE /api/v1/projects/A` or `PATCH /api/v1/projects/A/github`, OR either requests `GET /api/v1/projects/B/tasks`,
- **Then** the backend rejects each unauthorized action with `403 Forbidden` (or `404` for non-member isolation) without mutating PGlite.

### AC-PWA-01: Installability, Offline Read Fallback & Logout Cache Purge
- **Given** a signed-in user viewing a previously loaded project,
- **When** network connectivity drops (`offline`),
- **Then** the app shell renders cached read-only views without crashing, displays a visible `"Offline Mode"` banner, and disables write/AI controls.
- **And** `/api/v1/auth/*`, `/api/v1/ai/*`, `/api/v1/events/*`, and `/api/v1/webhooks/*` are verified `NetworkOnly` in Service Worker config.
- **And When** the user signs out, **Then** all Workbox private API `CacheStorage` buckets and TanStack Query caches are purged so private project data cannot be viewed offline after logout.
- **And** Lighthouse PWA audit confirms a valid `manifest.webmanifest` (`192x192`, `512x512`, `maskable` icons) and registered Service Worker.

---

## 2. Module 1: Dashboard (`[v1.0]`)

### AC-DASH-01: Aggregated Metrics & My Work Queue
- **Given** a signed-in user belonging to 2 projects with 3 assigned tasks, 1 critical open bug, and 1 linked repo with a failed CI run,
- **When** they load `/dashboard`,
- **Then** KPI cards display accurate counts (`2` projects, `3` assigned tasks, `1` open critical bug, `Failed` CI health), and `"My Work"` lists only items assigned to the current user sorted by priority/due date.

### AC-DASH-02: Quick Actions & Scoped Activity Timeline
- **Given** a user on `/dashboard`,
- **When** they click `+ New Task` or `+ Report Bug`,
- **Then** the creation modal opens without leaving the dashboard, and after submission the new item immediately appears in `"My Work"` (if assigned) and the Recent Activity timeline (which contains events strictly from projects the user belongs to).

---

## 3. Module 2: Project Management (`[v1.0]`)

### AC-PROJ-01: Project CRUD & Atomic Shared Issue Numbering
- **Given** an authenticated user creating a project named `"DevFlow"` with key `"DF"`,
- **When** they submit the form (`POST /api/v1/projects`),
- **Then** the project is persisted with the creator assigned as `Owner/Admin`, and subsequent tasks and bugs share an atomic per-project sequence starting at `DF-1`, `DF-2`, ... without duplicates under concurrent creation.
- **And When** an `Owner/Admin` edits project metadata, archives (`status = Archived`), or deletes the project, **Then** changes persist in PGlite and reflect on Project Overview metrics.
- **And When** a duplicate project key is entered, **Then** validation blocks creation (`409 Conflict`).

### AC-PROJ-02: Lightweight Milestones
- **Given** a Project `Owner/Admin` or `Member` creating a milestone `"Beta Release"` with a target date,
- **When** tasks/bugs are linked to `"Beta Release"` and 2 of 4 are completed (`Done` / `Closed`),
- **Then** the Milestone card displays `50%` progress accurately.

### AC-PROJ-03: GitHub Repository Linking (Project-Scoped Webhook)
- **Given** a Project `Owner/Admin` in Project Settings,
- **When** they submit a valid `owner/repo` and GitHub PAT,
- **Then** the backend verifies repository access via GitHub API, encrypts the PAT at rest (`AES-256-GCM`) in PGlite (never returning plaintext in API responses), and displays a project-scoped webhook URL (`/api/v1/webhooks/github/:projectId`) and secret.
- **And When** credentials are invalid, **Then** the connection test fails gracefully with an actionable error and nothing invalid is saved.

---

## 4. Module 3: Task Management (`[v1.0]`)

### AC-TASK-01: Task CRUD, Kanban & List View Parity
- **Given** a `Member` in a project with 5 fixed columns (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`),
- **When** they create, edit (title, Markdown Write/Preview description, priority, assignee, labels, due date), move a task via drag-and-drop or keyboard `<Select>` (`PATCH /api/v1/tasks/:id`), or delete their own task,
- **Then** PGlite persists the change and both Kanban Board and List View stay synchronized.

### AC-TASK-02: Task Filtering, Search & Subtask Toggling
- **Given** a project with 20+ tasks having varied priorities, assignees, milestones, and labels,
- **When** the user filters by `Priority: High` and searches a keyword,
- **Then** only matching tasks render in both views; toggling any subtask checkbox persists immediately and updates the card's subtask progress bar.

### AC-TASK-03: AI Subtask Breakdown
- **Given** a `Member` viewing a task with a title and description,
- **When** they click `"Generate Subtasks with AI"` (`POST /api/v1/ai/task-breakdown`),
- **Then** the backend calls Gemini (`GEMINI_MODEL`) with the task and project tech stack context and returns 3–8 proposed subtasks in a reviewable checklist without saving automatically.
- **And When** the user edits/selects items and clicks `"Save Subtasks"`, **Then** only selected subtasks are persisted under that task.

---

## 5. Module 4: Bug Tracking (`[v1.0]`)

### AC-BUG-01: Structured Bug Creation & Lifecycle Transitions
- **Given** a `Member` or `Admin` on the Bugs page,
- **When** they submit a bug with Title, Severity (`Critical`), Status (`Open`), Steps to Reproduce, Expected/Actual Behavior, Environment, Markdown Image URL, and Stack Trace,
- **Then** a bug record (e.g., `DF-15`) is persisted, appears in the severity-filterable Bug Tracker, and notifies the assignee via SSE.
- **And When** the developer updates status along `Open` -> `Triaged` -> `In Progress` -> `Resolved` (with resolution notes) -> `Closed`, **Then** each transition persists and records an `activity_logs` audit entry.

### AC-BUG-02: AI Bug Root-Cause Diagnosis
- **Given** an existing bug with reproduction steps and a stack trace,
- **When** an authorized user clicks `"Analyze with AI"` (`POST /api/v1/ai/bug-diagnose`),
- **Then** the backend returns a structured analysis (probable root cause, suspected components, suggested fix) without exposing internal server secrets.
- **And** clicking `"Continue in AI Assistant"` opens the AI Assistant pre-seeded with the bug's context.

---

## 6. Module 5: AI Coding Assistant (`[v1.0]`)

### AC-AI-01: Streaming Contextual Chat, History & Context Pre-Load
- **Given** an authenticated `Member` in `/ai` or launching `"Ask AI"` from a Task, Bug, or Failed CI Run,
- **When** they send a coding prompt to `POST /api/v1/ai/chat`,
- **Then** the Express server proxies the request to Gemini API (no Gemini API key exists in frontend network requests or bundle), streams response chunks via SSE, renders sanitized Markdown and syntax-highlighted code blocks with a working `Copy` button, and persists the conversation in `ai_conversations` / `ai_messages`.
- **And When** the user refreshes or returns later, **Then** they can list and reopen saved project/task/bug AI conversations from history.

### AC-AI-02: Rate Limiting, Daily Quotas & Error Resilience
- **Given** a user exceeding the configured rate limit (`express-rate-limit`) or daily `AI_DAILY_USER_QUOTA`, OR an upstream Gemini API timeout,
- **When** the request fails,
- **Then** the API returns `429` or `502/504` with a structured error, the UI preserves the user's unsent prompt in the composer, and offers a `Retry` action (when transient).

---

## 7. Module 6: Team Collaboration (`[v1.0]`)

### AC-TEAM-01: Signed Single-Use Project Invitation Flow
- **Given** a Project `Admin` generating an invite link for `Member` role,
- **When** another user opens `/invite/:token` and signs in or registers,
- **Then** they are added to `project_members` with `Member` role, attempting to reuse the same token fails (`410 Gone` / `400`), and the project appears on their Dashboard.

### AC-TEAM-02: Threaded Comments, `@username` Mentions & Live SSE Notifications
- **Given** a project with members `@alex` and `@sam`,
- **When** `@alex` posts a comment containing `@sam` on task `DF-14`,
- **Then** the comment renders XSS-sanitized Markdown, logs an `activity_logs` entry, and `@sam` receives a live unread in-app notification over `GET /api/v1/events/stream` linking directly to `DF-14`.
- **And When** `@sam` clicks the notification (in Bell popover or `/notifications`), **Then** it marks as read and opens `DF-14`.

---

## 8. Module 7: DevOps Center (`[v1.0]`)

### AC-DEVOPS-01: Project-Scoped GitHub Webhook Security, Idempotency & Auto-Linking
- **Given** a linked GitHub repository on Project `DF`,
- **When** GitHub sends a `push`, `pull_request`, or `workflow_run` payload to `POST /api/v1/webhooks/github/:projectId` with a valid raw-body `X-Hub-Signature-256` and `X-GitHub-Delivery` ID,
- **Then** the server verifies the signature **before** parsing payload data, returns `200 OK`, stores the commit/PR/run in PGlite, and automatically links commits/PRs referencing `DF-14` to `DF-14` in `issue_github_links`.
- **And When** the same `X-GitHub-Delivery` ID is replayed, **Then** the server returns `200 OK` idempotently without creating duplicate records or notifications.
- **And When** a webhook arrives with a missing or invalid signature, **Then** the server rejects it with `401 Unauthorized` and makes zero DB writes.

### AC-DEVOPS-02: Repo Overview, Commits, PRs & AI CI Failure Diagnosis
- **Given** a connected repository with commits, open PRs, and a failed GitHub Actions workflow run,
- **When** a user opens the project's DevOps Center (or clicks manual Sync),
- **Then** Repo metadata, recent commits, open PRs, and workflow run statuses render accurately.
- **And When** a `Member` or `Admin` clicks `"Diagnose Failure with AI"` on a failed run, **Then** the backend fetches bounded failure logs (redirect-host allowlisted + max size capped + token truncated), queries Gemini, and displays actionable remediation steps.

### AC-DEVOPS-03: Automated CI/CD & Live Deployment Status (`< 10s` SSE SLA)
- **Given** a push to `main` passing tests, building the `node:22-slim` image, pushing to GHCR, and deploying to the Ubuntu VPS,
- **When** the pipeline sends a signed deployment webhook to `POST /api/v1/webhooks/deploy/:projectId` (`Staging` or `Production`),
- **Then** connected Dashboard and DevOps Center views update via `GET /api/v1/events/stream` **within 10 seconds** to display environment, commit SHA, status, and timestamp.

---

## 9. Responsive UI, Accessibility, PGlite Persistence & Deployment (`[v1.0]`)

### AC-UX-01: Responsive Breakpoints & Zero Overflow
- **Given** viewports at `1440x900` (Desktop), `834x1194` (Tablet), and `390x844` (Mobile),
- **When** navigating Dashboard, Task Board/List (all 5 statuses: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`), Bugs, AI Assistant, and DevOps Center,
- **Then** zero horizontal page overflow occurs (code blocks and wide tables scroll cleanly inside `overflow-x-auto` containers), and mobile displays the bottom nav/drawer cleanly.

### AC-UX-02: Accessibility Verification
- **Given** keyboard-only navigation (`Tab`, `Enter`, `Escape`),
- **When** navigating the sidebar, opening/closing drawers, moving task statuses, and copying AI code blocks,
- **Then** focus indicators are clearly visible, focus traps properly inside open modals, and automated Axe accessibility checks report zero critical/serious contrast or ARIA violations.

### AC-DEPLOY-01: Docker (`node:22-slim`), Graceful Shutdown, Nginx SSE & Backup Validation
- **Given** the `node:22-slim` container running behind Nginx on Ubuntu VPS with persistent `/app/data/pglite` volume,
- **When** `SIGTERM` is sent (`docker compose down`),
- **Then** Express drains active HTTP/SSE sockets and executes `await pglite.close()` cleanly before exit; upon `docker compose up -d`, `GET /api/v1/health` returns `200 OK` and all projects, tasks, and AI conversations remain intact.
- **And** SSE streams on `/api/v1/ai/chat` and `/api/v1/events/stream` deliver chunks immediately through Nginx without buffering delays.
- **And** executing the scheduled automated PGlite backup (using supported export or quiesced snapshot—never copying a live active directory) produces an archive that successfully restores and opens cleanly in a validation check.

---

## 10. Deferred `v1.1` Acceptance Criteria (Not Blocking `v1.0` Sign-Off)

- **`AC-V11-01` GitHub OAuth Login (`[v1.1]`)**: Signing in via GitHub OAuth links/creates user account and sets `httpOnly` session cookie.
- **`AC-V11-02` Binary Screenshot Uploads (`[v1.1]`)**: Uploading PNG/JPEG/WebP (`<= 2–5 MB`, magic-byte verified, SVG rejected) attaches screenshot to a bug and serves safely with `nosniff`.
- **`AC-V11-03` Manual `workflow_dispatch` Trigger (`[v1.1]`)**: Authorized `Member`/`Admin` triggers a GitHub Actions workflow branch run from DevOps Center UI (`Viewer` blocked `403`).
- **`AC-V11-04` Global Command Palette (`[v1.1]`)**: Pressing `Cmd/Ctrl + K` opens quick navigation/search across projects, tasks, and bugs.
- **`AC-V11-05` Bug-to-Task Relational Linking (`[v1.1]`)**: Linking a bug to an existing task displays reciprocal links in both detail drawers.
