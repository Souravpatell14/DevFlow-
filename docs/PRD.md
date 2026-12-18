# DevFlow — Product Requirements Document (PRD)

## 1. Document Purpose

This PRD defines the functional and non-functional requirements for **DevFlow** across all seven core modules, user roles, integrations, and operational constraints. Requirements are tagged consistently by release target:
- **`[v1.0]`** — Required for initial MVP launch (all P0 core features, Milestones, Auto-linking Commits/PRs, and automatic CI/CD).
- **`[v1.1]`** — Near-term polish release (GitHub OAuth login, binary screenshot uploads, manual `workflow_dispatch` trigger, Command Palette, Bug-to-Task linking).
- **`[v2+]`** — Future long-term enhancements.

---

## 2. User Roles & Permissions (RBAC)

Permissions are evaluated at the **Project** (and optional Workspace) level on every `/api/v1/*` request:

| Capability | Owner / Admin | Member (Developer) | Viewer (PM / Stakeholder / Guest) |
| :--- | :---: | :---: | :---: |
| Create / Archive / Delete Project | Yes | No | No |
| Manage Project Settings & GitHub Link | Yes | No | No |
| Invite / Remove Members & Assign Roles | Yes | No | No |
| Create / Edit / Move Tasks & Bugs | Yes | Yes | No |
| Delete Tasks & Bugs | Yes | Own items only | No |
| Comment & `@mention` Team Members | Yes | Yes | Yes |
| Use AI Coding Assistant & AI Triage | Yes | Yes | Read-only history |
| View DevOps Center (Commits, PRs, CI/CD) | Yes | Yes | Yes |
| Trigger GitHub Actions (`workflow_dispatch`, `[v1.1]`) | Yes | Yes (configurable) | No |

---

## 3. Functional Requirements by Module

### Module 1: Dashboard
- **`[v1.0]` Global & Project Summary Cards**: Display counts of active projects, tasks assigned to the current user, tasks due soon, open bugs by severity, and latest CI/CD build health.
- **`[v1.0]` My Work Queue**: Quick-access list of tasks and bugs assigned to the signed-in user, sortable by priority and due date, with one-click status updates.
- **`[v1.0]` Recent Activity Timeline**: Chronological feed (scoped strictly to the user's projects) of task transitions, new bugs, comments, AI insights, commits, and workflow runs, pushed live via SSE.
- **`[v1.0]` DevOps Health Strip**: At-a-glance status of connected repositories' default branch CI status and latest deployment environment status (`Active` / `In Progress` / `Failed`), updated within 10 seconds of webhook receipt via SSE.
- **`[v1.0]` Quick Actions**: Accessible shortcuts (`New Task`, `Report Bug`, `Ask AI`, `New Project`).
- **`[v1.1]` Global Command Palette (`Cmd/Ctrl + K`)**: Keyboard-driven search and quick navigation across projects, tasks, bugs, and global views.
- **`[v2+]` Customizable Widgets & Analytics Charts**: Burndown charts, velocity trends, and drag-and-drop dashboard customization.

### Module 2: Project Management
- **`[v1.0]` Project CRUD**: Create, view, edit, and archive/delete projects with name, unique key (e.g., `DF` for `DF-12` issue keys), description, tech stack tags, and status (`Active`, `On Hold`, `Archived`).
- **`[v1.0]` Project Overview Page**: Summary metrics (task completion %, open bugs, active milestones, linked repository, team roster).
- **`[v1.0]` Lightweight Milestones**: Create/edit milestones with target date and track progress calculated automatically from linked tasks/bugs.
- **`[v1.0]` GitHub Repository Linking**: Connect a project to a GitHub `owner/repo` using an encrypted GitHub PAT, validating connectivity and generating a **project-scoped webhook URL** (`/api/v1/webhooks/github/:projectId`) and secret for live sync.
- **`[v1.1]` GitHub OAuth Sign-In & Linking**: Authenticate users and link repositories via GitHub OAuth in addition to email/password + PAT.
- **`[v2+]` Sprint Planning & Capacity Management**: Time-boxed sprints, story points, team workload heatmaps, and project templates.

### Module 3: Task Management
- **`[v1.0]` Kanban Board View**: Interactive drag-and-drop (plus keyboard/dropdown status move for accessibility) across 5 fixed columns: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`.
- **`[v1.0]` List / Table View**: Filterable, sortable table view of all project tasks for dense triage and bulk scanning.
- **`[v1.0]` Task Detail Drawer / Modal**:
  - Atomic project-wide sequential issue key (e.g., `DF-14`), title, split Write/Preview Markdown description.
  - Status, Priority (`Urgent`, `High`, `Medium`, `Low`), Assignee, Milestone, Labels, Due Date.
  - Subtasks / Checklist items with toggleable completion and progress bar.
  - Auto-linked GitHub Commits / Pull Requests.
- **`[v1.0]` AI Task Breakdown**: One-click **"Generate Subtasks with AI"** button on any task that sends title, description, and project tech stack to Gemini and proposes 3–8 actionable subtasks for user review before saving.
- **`[v1.0]` Auto-Link Commits & PRs**: Parse commit messages, branch names, and PR titles for project issue keys (e.g., `DF-14`) via GitHub webhooks and link them automatically to matching tasks or bugs.
- **`[v1.0]` Search & Filters**: Filter by assignee, priority, status, label, milestone, or text search.
- **`[v2+]` Custom Workflows, WIP Limits & Dependencies**: Per-project custom Kanban columns, WIP limits, blocking relationships, and Gantt timeline.

### Module 4: Bug Tracking
- **`[v1.0]` Dedicated Bug Tracker View**: Filterable list/board dedicated to defect tracking within each project.
- **`[v1.0]` Structured Bug Report Form**:
  - Atomic project issue key (e.g., `DF-15`), Title, Severity (`Critical`, `High`, `Medium`, `Low`), Status (`Open`, `Triaged`, `In Progress`, `Resolved`, `Closed`).
  - Steps to Reproduce, Expected Behavior, Actual Behavior, Environment/OS/Browser/Commit Hash.
  - Pasted stack trace/logs and Markdown image URLs (split Write/Preview Markdown).
  - Assignee, Milestone.
- **`[v1.0]` AI Bug Triage & Fix Assistant**:
  - **"Analyze with AI"** action inside a bug detail view that analyzes stack trace, reproduction steps, and environment via Gemini to suggest likely root causes, affected layers, and candidate fix approaches.
  - Option to escalate/open the bug context directly inside the **AI Coding Assistant**.
- **`[v1.0]` Bug Lifecycle Tracking**: Status transitions (`Open` -> `Triaged` -> `In Progress` -> `Resolved` -> `Closed`), severity updates, resolution notes, and activity audit trail.
- **`[v1.1]` Binary Screenshot Uploads**: Direct image file uploads (`PNG`, `JPEG`, `WebP`; max 2–5 MB, magic-byte validated, SVG disallowed) stored in a mounted `/data/uploads` volume.
- **`[v1.1]` Bug-to-Task Linking**: Explicit relational link between Bug records and Tasks (plus manual GitHub PR linking).
- **`[v2+]` Automated Error Ingestion Webhook**: Receive Sentry-like JSON crash payloads to auto-create draft bug reports.

### Module 5: AI Coding Assistant (Gemini API)
- **`[v1.0]` Dedicated AI Workspace & Contextual Drawer**: Accessible both as a full module page (`/ai`) and as a slide-over drawer from any Task, Bug, or Failed CI Run.
- **`[v1.0]` Core AI Capabilities**:
  1. **Code Generation**: Generate boilerplate, functions, API endpoints, tests, or SQL schemas from natural language + project tech stack context.
  2. **Code Explanation & Refactoring**: Paste code snippets to get explanations, complexity/edge-case notes, and cleaner refactors.
  3. **Bug Debugging**: Pre-load bug description + stack trace to diagnose issues and propose patched code snippets.
  4. **Commit & PR Description Helper**: Draft conventional commit messages or PR summaries from task/bug details and pasted diff.
  5. **CI/CD Failure Explainer**: Summarize failed GitHub Actions step logs or error snippets and suggest remediation.
- **`[v1.0]` Streaming Responses & Code UX**: SSE streaming responses via `POST /api/v1/ai/chat`, syntax-highlighted code blocks, one-click copy, and prompt starter templates.
- **`[v1.0]` Conversation Persistence**: Save AI chat threads in PGlite scoped to a Project (and optionally linked to a specific Task, Bug, or CI Run) so team members can list and reopen past AI solutions.
- **`[v1.0]` Guardrails & Usage Controls**: Server-side API key isolation, env-configurable `GEMINI_MODEL` (never hardcoded to an obsolete model), per-user daily request quotas and rate limiting, prompt/log token truncation, prompt-injection boundary framing, and AI review disclaimer.
- **`[v2+]` Direct GitHub Branch/PR Creation**: Allow AI assistant to inspect repository tree via GitHub API and open draft PRs directly.

### Module 6: Team Collaboration
- **`[v1.0]` Member Invitations**: Generate signed, single-use copyable invite links (`/invite/:token`) with role assignment (`Admin`, `Member`, `Viewer`), with optional SMTP email delivery when configured in `.env`.
- **`[v1.0]` Threaded Comments & `@mentions`**: Markdown comments on Tasks and Bugs supporting `@username` autocomplete (using unique user handles) and notifications.
- **`[v1.0]` Project Activity Feed**: Unified log of human actions, AI actions, and GitHub/DevOps events.
- **`[v1.0]` In-App Notification Center**: Topbar bell indicator + `/notifications` view with live SSE updates, unread badge, mark-as-read, and deep links to the exact task, bug, or failed build.
- **`[v2+]` Real-Time Presence, Web Push & External Chat Bots**: Live board cursors, Web Push notifications, and Slack/Discord outbound webhooks.

### Module 7: DevOps Center
- **`[v1.0]` Repository Overview**: Display connected GitHub repo metadata (default branch, visibility, open PR count, latest commits) with manual sync/refresh.
- **`[v1.0]` Pull Requests & Commits Feed**: List recent commits and open/merged PRs; auto-link PRs/commits to Tasks or Bugs when issue keys (e.g., `DF-14`) appear in commit messages, branch names, or PR titles.
- **`[v1.0]` GitHub Actions Pipeline Monitor**:
  - List recent workflow runs (workflow name, branch, trigger event, status, duration, actor, timestamp) synced via project-scoped GitHub Webhooks (`/api/v1/webhooks/github/:projectId`) and API refresh.
  - View run job/step breakdown and failure summary; one-click **"Diagnose Failure with AI"** (safe bounded log retrieval).
- **`[v1.0]` Deployment Status Tracker & Automated CI/CD**:
  - Automatic GitHub Actions CI/CD pipeline building Docker images (`node:22-slim`), pushing to GHCR, and deploying to Ubuntu VPS behind Nginx.
  - Track deployment environments (`Staging`, `Production`) via GitHub Deployments webhook or signed project-scoped deployment webhook (`/api/v1/webhooks/deploy/:projectId`).
  - Show current live commit SHA, version tag, deploy timestamp, and status (`Active`, `In Progress`, `Failed`) updated live via SSE within 10 seconds.
- **`[v1.1]` Manual `workflow_dispatch` Trigger**: Trigger GitHub Actions `workflow_dispatch` runs directly from the DevOps Center UI (for authorized roles).
- **`[v2+]` Automated Rollback & VPS Resource Telemetry**: One-click rollback dispatch and CPU/RAM/disk metrics agent.

---

## 4. Non-Functional Requirements

### 4.1 Security
- Authentication via email/password (`crypto.scrypt` or `argon2` on `node:22-slim`) + signed JWT in `httpOnly`, `Secure` (HTTPS prod), `SameSite=Lax` cookies, backed by `users.token_version` for immediate revocation on logout or role changes.
- Explicit CSRF protection (`Origin`/`Referer` verification or double-submit CSRF token) on all cookie-authenticated mutating `/api/v1/*` routes.
- Optional `ALLOW_PUBLIC_SIGNUP` env flag to restrict registration on private deployments.
- Third-party GitHub PATs and webhook secrets encrypted at rest using `AES-256-GCM` (`ENCRYPTION_KEY`).
- Project-scoped GitHub webhooks verified via HMAC-SHA256 (`X-Hub-Signature-256`) against the **raw request body** before parsing or trusting any payload fields; `X-GitHub-Delivery` stored for idempotency.
- GitHub Actions `.zip` log downloads constrained by host allowlist (prevent SSRF) and max archive/uncompressed size caps (prevent zip-bomb OOM).
- Gemini API key stored strictly on the backend; never bundled in Vite frontend assets.
- Rate limiting on `/api/v1/auth/*` and `/api/v1/ai/*` endpoints plus per-user daily AI quotas.
- Strict Zod input validation and sanitized Markdown rendering (`rehype-sanitize`) to prevent Stored XSS.

### 4.2 Performance & Responsiveness
- API P95 latency < 250ms for standard CRUD endpoints.
- First Contentful Paint (FCP) < 1.5s on standard broadband.
- Paginated queries for task lists, bug lists, commits, workflow runs, and activity logs (default 25–50 items/page) with proper SQL indexes.
- Full responsive layout support: Desktop (`>= 1280px`), Tablet (`768px–1279px`), Mobile (`< 768px`).

### 4.3 PWA & Offline Behavior
- Valid `manifest.webmanifest` and service worker (`vite-plugin-pwa`) enabling installation on desktop and mobile.
- App shell and safe read-only project/task/bug views cached for offline **read-only** viewing with a clear **"Offline Mode"** banner; write actions and AI queries gracefully disabled offline.
- **PWA Cache Security**: `/api/v1/auth/*`, `/api/v1/ai/*`, `/api/v1/events/*`, and `/api/v1/webhooks/*` MUST use `NetworkOnly` (never cached). Logout MUST purge all Workbox `CacheStorage` API caches and TanStack Query in-memory state.

### 4.4 Accessibility (a11y)
- Conform to **WCAG 2.1 Level AA** contrast ratios and focus management.
- Full keyboard navigation, including non-drag-and-drop status change controls on Kanban cards.
- Semantic HTML landmarks, ARIA labels on icon buttons, and `prefers-reduced-motion` support.

### 4.5 Scalability, Persistence & Operational Constraints
- **Single-Node PGlite Architecture**: PGlite (`drizzle-orm/pglite`) runs embedded inside the single Express container (`node:22-slim`). Multi-container horizontal scaling against one PGlite directory is unsupported.
- **Graceful Shutdown**: On `SIGTERM`/`SIGINT`, Express drains HTTP/SSE connections and executes `await pglite.close()` before exit.
- **Safe Backups & Retention**: Never copy a live PGlite directory while writes are active; use supported PGlite backup/export mechanisms (`dumpDataDir()` or brief container-quiesced snapshot), enforce backup retention rotation + periodic restore validation, cap stored CI log excerpts, and prune aged raw webhook/event rows.
- **Database Migration Path**: Drizzle ORM PostgreSQL schema allows clean future migration to standalone managed PostgreSQL.

---

## 5. High-Level Data Model (Core Entities)

- `users` (id, name, username [unique handle for `@mentions`], email, password_hash, token_version, avatar_url, github_username, created_at)
- `projects` (id, name, key [unique], description, tech_stack, status, owner_id, next_issue_number, github_repo, github_token_enc, webhook_secret_enc, created_at)
- `project_members` (project_id, user_id, role, joined_at)
- `project_invites` (id, project_id, email, role, token_hash, expires_at, accepted_at)
- `milestones` (id, project_id, title, description, due_date, status)
- `tasks` (id, project_id, issue_key [unique], title, description, status, priority, labels, assignee_id, milestone_id, due_date, position, created_by, created_at, updated_at)
- `subtasks` (id, task_id, title, is_completed, position)
- `bugs` (id, project_id, issue_key [unique], title, severity, status, steps_to_reproduce, expected_behavior, actual_behavior, environment, stack_trace, resolution_notes, linked_task_id [v1.1], assignee_id, milestone_id, created_by, created_at, updated_at)
- `issue_github_links` (id, project_id, entity_type [`task`|`bug`], entity_id, link_type [`commit`|`pr`], external_ref, title, url, author, created_at)
- `comments` (id, project_id, entity_type, entity_id, author_id, body, created_at)
- `notifications` (id, user_id, project_id, type, title, link_path, is_read, created_at)
- `ai_conversations` (id, project_id, user_id, context_type, context_id, title, created_at)
- `ai_messages` (id, conversation_id, role, content, model, token_count, created_at)
- `workflow_runs` (id, project_id, github_run_id, workflow_name, branch, event, status, conclusion, actor, html_url, failure_excerpt, started_at, completed_at)
- `deployments` (id, project_id, environment, commit_sha, version_tag, status, deployer, deployed_at)
- `webhook_deliveries` (delivery_id [unique], project_id, event_type, received_at)
- `activity_logs` (id, project_id, actor_id, action_type, entity_type, entity_id, metadata_json, created_at)

---

## 6. Remaining Open Decisions

1. **Public Sign-Up Default**: Confirm whether `ALLOW_PUBLIC_SIGNUP` should default to `true` (open registration) or `false` (invite-only self-hosted) in `.env.example`.
2. **Gemini Quota Thresholds**: Finalize default daily per-user request limit (e.g., 50 requests/day) and max context token budget before Phase 3 implementation.
