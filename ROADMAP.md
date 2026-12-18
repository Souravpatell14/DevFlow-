# DevFlow — Development Roadmap

Status values: `COMPLETED` | `IN PROGRESS` | `PENDING` | `BLOCKED`

---

## Pre-Phase Foundation (Repository & Initial UI)
- **Step 1 & 2 — Planning & UI/UX Design Docs (`docs/`)**: `COMPLETED`
- **Step 3A — Git & Root Initialization (`.gitignore`, `README.md`)**: `COMPLETED`
- **Step 3B — Monorepo, Vite/React Shell, Express, Drizzle + PGlite Health**: `COMPLETED`
- **Step 4A — Initial Dark Dashboard UI (`DashboardPage` + 7 Sections)**: `COMPLETED`
- **PGlite OneDrive/PID-Reuse Lock Stabilization**: `COMPLETED`

---

## Implementation Phases

### PHASE 1 — FOUNDATION STABILIZATION (`COMPLETED`)
- [x] Verify frontend-backend communication (`/api/v1/health` direct & Vite proxy `200 OK`) — `COMPLETED`
- [x] Diagnose and fix `API Offline` / PGlite Windows PID-reuse lock issue — `COMPLETED`
- [x] Add automated backend test runner (`tsx --test`) & real API integration tests for `/api/v1/health`, `/api/v1/dashboard`, error handling, and PGlite persistence — `COMPLETED`
- [x] Implement real backend endpoint `GET /api/v1/dashboard` reading live readiness/counts from PGlite — `COMPLETED`
- [x] Wire `DashboardPage` to real `/api/v1/dashboard` endpoint with explicit mock indicator while modules are pending — `COMPLETED`

### PHASE 2 — DATABASE AND AUTHENTICATION (`COMPLETED`)
- [x] Design & implement full Drizzle PostgreSQL-compatible schemas (`users`, `projects`, `project_members`, `project_invites`, `milestones`, `tasks`, `subtasks`, `bugs`, `issue_github_links`, `comments`, `notifications`, `ai_conversations`, `ai_messages`, `ai_usage_logs`, `workflow_runs`, `deployments`, `webhook_deliveries`, `activity_logs`) — `COMPLETED`
- [x] Implement idempotent startup SQL migration runner before HTTP listen — `COMPLETED`
- [x] Implement password hashing (`crypto.scrypt`), `POST /api/v1/auth/register`, `login`, `logout`, `logout-all`, `GET /api/v1/auth/me`, `httpOnly` JWT cookies, `token_version` revocation, `ALLOW_PUBLIC_SIGNUP`, and CSRF `Origin`/`Referer` middleware — `COMPLETED`
- [x] Implement RBAC middleware (`Owner/Admin`, `Member`, `Viewer`) and User Profile / Security `/settings` APIs + UI (`/login`, `/register`, `/settings`) — `COMPLETED`
- [x] Add automated auth, session revocation, CSRF, and RBAC tests (`backend/tests/auth.test.ts`) — `COMPLETED`

### PHASE 3 — CORE PROJECT MANAGEMENT (`COMPLETED`)
- [x] Projects CRUD (`POST/GET/PATCH/DELETE /api/v1/projects`) with atomic `next_issue_number` — `COMPLETED`
- [x] Project Members & Milestones CRUD + Overview metrics — `COMPLETED`
- [x] Tasks CRUD + Subtasks CRUD + 5-column Kanban (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) + List view + search/filters — `COMPLETED`
- [x] Task comments (`@username` parsing) & activity history logging — `COMPLETED`
- [x] Replace mock Dashboard data 100% with real PGlite-backed project/task/activity/deadline data and remove mock badge — `COMPLETED`

### PHASE 4 — BUG TRACKER (`COMPLETED`)
- [x] Bugs CRUD with severity (`Critical`, `High`, `Medium`, `Low`) & lifecycle status (`Open`, `Triaged`, `In Progress`, `Resolved`, `Closed`) — `COMPLETED`
- [x] Bug detail drawer, Markdown Write/Preview, stack trace viewer, comments, and resolution tracking — `COMPLETED`

### PHASE 5 — TEAM COLLABORATION (`COMPLETED`)
- [x] Signed single-use project invite links (`/invite/:token`) & Team Management screen — `COMPLETED`
- [x] In-app Notifications API + `/notifications` + Bell popover — `COMPLETED`
- [x] Real-time Server-Sent Events (`GET /api/v1/events/stream`) for notifications & activity updates — `COMPLETED`

### PHASE 6 — AI CODING ASSISTANT (`BLOCKED` — live key pending)
- [~] Verify currently supported `GEMINI_MODEL` via official Gemini API docs (`gemini-3.8-flash` / `gemini-4-hydrogen` / `gemini-4-neon` verified in docs; live API key prompt test `BLOCKED` until `GEMINI_API_KEY` is provided in `.env`) — `BLOCKED`
- [x] Backend Gemini service (`@google/genai@3.11.0`), SSE streaming (`POST /api/v1/ai/chat`), code explanation, bug/CI diagnosis, task breakdown, daily quotas & rate limiting (`backend/tests/ai.test.ts`) — `COMPLETED`
- [x] Frontend `/ai` workspace + Context Preview + conversation history CRUD (`ai_conversations`, `ai_messages`) + Viewer read-only enforcement + AI review disclaimer — `COMPLETED`

### PHASE 7 — GITHUB INTEGRATION (`COMPLETED`)
- [x] Encrypted GitHub PAT storage (`AES-256-GCM`) + repo linking & connectivity verification — `COMPLETED`
- [x] Project-scoped webhooks (`/api/v1/webhooks/github/:projectId` & `/deploy/:projectId`) with raw-body HMAC-SHA256 verification and `X-GitHub-Delivery` idempotency — `COMPLETED`
- [x] DevOps Center UI (Repo Overview, Commits, PRs, Actions Workflow Runs, Deployment Status, issue-key auto-linking) — `COMPLETED`

### PHASE 8 — CI PIPELINE (`COMPLETED`)
- [x] Create `.github/workflows/ci.yml` (`push` to `main`, `pull_request` to `main`, Node 22, `npm ci`, `typecheck`, `lint`, tests, production builds) — `COMPLETED`

### PHASE 9 — DOCKER (`COMPLETED`)
- [x] Multi-stage `node:22-slim` Dockerfiles, `docker-compose.yml`, `/api/v1/health` checks, persistent PGlite volume, `stop_grace_period: 30s`, secure env config — `COMPLETED`

### PHASE 10 — CONTINUOUS DEPLOYMENT (`BLOCKED` — user approval required for VPS deploy)
- [x] GHCR image publish workflow, Ubuntu VPS deploy workflow (`.github/workflows/deploy.yml`), Nginx reverse proxy + TLS + SSE buffering config (`deploy/nginx.vps.conf`, `deploy/nginx.container.conf`), safe PGlite backup (`deploy/backup-pglite.sh`) & rollback runbook (`docs/DEPLOYMENT.md`) — `COMPLETED`
- [ ] Live deployment to Ubuntu VPS *(awaiting explicit user approval & VPS credentials)* — `BLOCKED`

### PHASE 11 — FINAL QUALITY AND PRODUCTION READINESS (`COMPLETED`)
- [x] End-to-end responsive UI, API integration, auth/RBAC, security, PGlite persistence, `ErrorBoundary`, PWA (`vite-plugin-pwa@2.0.0` + `NetworkOnly` sensitive routes + logout cache purge), and deployment docs verification — `COMPLETED`
