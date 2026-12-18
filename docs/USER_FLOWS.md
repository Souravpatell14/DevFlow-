# DevFlow — User Flows

## 1. Navigation & Entry Architecture

DevFlow uses a persistent workspace shell once authenticated:
- **Global Views**: `Dashboard` (`/dashboard`), `Projects` (`/projects`), `AI Assistant` (`/ai`), `Notifications` (`/notifications`), `Settings` (`/settings`)
- **Project-Scoped Views** (under `/projects/:projectId/*`): `Overview`, `Tasks` (`Board` / `List`), `Bugs`, `DevOps Center`, `Team` (all members), `Settings` (`Owner/Admin` only)
- **Project Switcher**: Switching projects preserves the active module sub-route (`/tasks`, `/bugs`, `/devops`, `/team`, or `/settings` if Admin on the target project); otherwise navigates to `/projects/:newProjectId/overview`.
- **Mobile Bottom Bar Project Resolution**: Tapping `Tasks` or `Bugs` from a global view resolves via `lastActiveProjectId` -> first accessible project -> or `/projects` empty state if the user has zero projects.
- **Search Scope**: `v1.0` provides search/filtering inside individual module toolbars (`Projects`, `Tasks`, `Bugs`, `DevOps`); `[v1.1]` adds Global Command Palette (`Cmd/Ctrl + K`).

All backend endpoints are standardized under `/api/v1/*`.

---

## 2. Core User Journey Overview

```mermaid
flowchart LR
    A["Auth / Onboarding"] --> B["Dashboard"]
    B --> C["Create Project & Link GitHub"]
    C --> D["Create Tasks & AI Subtasks"]
    D --> E["Kanban Execution & Collaboration"]
    E --> F["Bug Reporting & AI Root-Cause"]
    F --> G["AI Coding Assistant Fix"]
    G --> H["GitHub Push / PR / CI Webhook"]
    H --> I["DevOps Center & VPS Deployment Status"]
```

---

## 3. Detailed User Flows

### Flow 1: User Onboarding, Authentication & Sign Out
**Actors**: New User (Student, Solo Dev, Team Lead)

1. User visits DevFlow URL (or opens installed PWA).
2. Unauthenticated user lands on **Sign In / Create Account** screen (centered dark card).
3. **Registration Path** (`v1.0` email/password; `ALLOW_PUBLIC_SIGNUP` checked on server):
   - Enters Name, unique `@username` handle, Email, and Password.
   - `POST /api/v1/auth/register` hashes password, creates user in PGlite, sets `httpOnly` `SameSite=Lax` auth cookie, and redirects to **Dashboard**.
4. **Sign In Path**:
   - Enters Email + Password -> `POST /api/v1/auth/login` verifies credentials and sets auth cookie.
5. **Invite Acceptance Path**:
   - User clicks a signed single-use invite link (`/invite/:token`).
   - If not signed in, prompts Sign Up / Sign In while preserving `inviteToken`.
   - Upon auth, server validates token signature/expiry/unused state, adds user to `project_members` with the invited role, marks invite used, and redirects to **Project Overview**.
6. **Sign Out Path**:
   - User clicks **Sign Out** -> `POST /api/v1/auth/logout` increments `users.token_version` (invalidating existing JWTs), clears the `httpOnly` cookie, and the client **purges all Workbox private API caches (`CacheStorage`) and TanStack Query memory**.
7. **Error / Edge States**:
   - Duplicate email or `@username` -> inline field error (`409 Conflict`).
   - Invalid login credentials -> generic error (`401 Unauthorized`).
   - Expired or already-used invite token -> clear recovery screen with option to go to Dashboard.

---

### Flow 2: Project Setup & GitHub Linking
**Actors**: Owner / Admin

1. From Dashboard or Sidebar, user clicks **`+ New Project`**.
2. Enters Project Name (e.g., `CampusCart`), Unique Key (`CC`, auto-suggested & editable), Description, and Tech Stack tags (`React`, `Express`, `PostgreSQL`).
3. Project is created via `POST /api/v1/projects`; creator becomes `Owner/Admin` and lands on **Project Overview** (can also create **Milestones** with target dates).
4. User opens **Project -> Settings -> GitHub Integration** (`Owner/Admin` only; `Member`/`Viewer` see `403` if visiting directly):
   - Enters GitHub `owner/repo` and GitHub PAT (`v1.0`; OAuth linking planned in `v1.1`).
   - System tests GitHub API connectivity (`GET /repos/:owner/:repo`) and verifies access.
   - System generates and displays a **Project-Scoped Webhook URL** (`/api/v1/webhooks/github/:projectId`) + **Webhook Secret** for GitHub Repo Settings (`push`, `pull_request`, `workflow_run`, `deployment_status`).
5. System encrypts token/secret (`AES-256-GCM`) and stores in PGlite; DevOps Center immediately populates initial commits, open PRs, and recent workflow runs.

---

### Flow 3: Task Creation, AI Breakdown & Kanban Execution
**Actors**: Developer / Project Manager

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant UI as Kanban / Task Drawer
    participant API as Express API (/api/v1)
    participant AI as Gemini API
    participant DB as PGlite (Drizzle)

    Dev->>UI: Create Task ("Implement JWT Auth")
    UI->>API: POST /api/v1/projects/:id/tasks
    API->>DB: Atomic next_issue_number -> Insert Task (DF-14)
    Dev->>UI: Click "Generate Subtasks with AI"
    UI->>API: POST /api/v1/ai/task-breakdown
    API->>AI: Prompt with Task + Project Tech Stack
    AI-->>API: Structured JSON Subtask List
    API-->>UI: Return proposed subtasks
    Dev->>UI: Review, edit/uncheck, click "Add Selected"
    UI->>API: POST /api/v1/tasks/:id/subtasks
    API->>DB: Save Subtasks
```

1. User opens **Tasks** module (defaults to 5-column Kanban Board on desktop/tablet, or Single-Column Status Tabs / List View on mobile covering all 5 statuses: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`).
2. Clicks **`+ Add Task`** (if opened globally from Dashboard or Topbar `+ Create`, modal includes a **Project Selector** filtered to writable projects only, disabling submission if none exist), enters Title, split `Write | Preview` Markdown Description, Priority (`High`), Assignee, and Milestone. Server atomically assigns `DF-14`.
3. Opens Task Detail drawer and clicks **`Generate Subtasks with AI`** (hidden/disabled for `Viewer`).
4. Backend sends task title/description + project tech stack tags to Gemini (`GEMINI_MODEL`) and returns 3–8 suggested subtasks.
5. User reviews, unchecks or edits suggestions, and confirms; subtasks save to PGlite and can be toggled complete.
6. During work:
   - Developer moves card from `To Do` -> `In Progress` (via drag-and-drop or accessible status dropdown).
   - Developer pushes commit `feat: add jwt middleware (DF-14)` -> GitHub webhook auto-links commit/PR to `DF-14` via `issue_github_links`.
   - Teammate reviews PR and task moves to `In Review` -> `Done`.

---

### Flow 4: Bug Reporting, AI Diagnosis & Resolution
**Actors**: QA / Teammate / Developer

1. User clicks **`Report Bug`** (from Bugs tab or global `+ Create`; global modal includes writable Project Selector).
2. Fills structured form:
   - Title, Severity (`Critical`), Status (`Open`), Environment (`Ubuntu 24.04 / Chrome 130`), Steps to Reproduce, Expected vs. Actual Behavior (Markdown `Write | Preview` + optional image URLs; binary uploads in `v1.1`), and pasted Stack Trace.
3. Server atomically assigns next project key (e.g., `DF-15`) in `Open` status; assigned developer receives a live SSE **in-app notification**.
4. Assigned developer opens `DF-15` and clicks **`Analyze with AI`** (`POST /api/v1/ai/bug-diagnose`; disabled/hidden for `Viewer`).
5. Gemini analyzes reproduction steps + stack trace + project stack and returns a structured diagnosis:
   - *Probable Root Cause*
   - *Files/Layers to Inspect*
   - *Suggested Fix Approach*
6. Developer clicks **`Continue in AI Assistant`** if deeper interactive debugging is needed (opens AI drawer pre-loaded with bug context).
7. Once fixed and merged, developer transitions status `Open` -> `Triaged` -> `In Progress` -> `Resolved` (with resolution notes) -> `Closed`.

---

### Flow 5: Contextual AI Coding Assistant Session
**Actors**: Developer / Student Developer (`Viewer`: read-only history only)

1. User opens **AI Assistant** module (`/ai`) or clicks **`Ask AI`** drawer from a Task, Bug, or Failed CI Run.
2. Selects project context (auto-selected if launched from a project/task/bug/run, shown as an expandable **Context Preview Chip** that can be detached/cleared for general chat) and optionally picks a prompt starter (`Explain Code`, `Write Unit Tests`, `Debug Error`, `Draft PR Description`).
3. User submits prompt (`Enter` sends; `Shift+Enter` inserts newline) to `POST /api/v1/ai/chat`. (`Viewer` users can read existing project conversations, while composer and rename/delete controls are disabled with a clear read-only notice.)
4. Express validates auth, RBAC, CSRF origin, rate limit, and daily user AI quota; builds system prompt with bounded safe project context; and streams Gemini output via **SSE**.
5. UI renders tokens incrementally with syntax-highlighted code blocks, a **`Copy`** button on each block, and the persistent review disclaimer (*"AI-generated code and diagnoses should be reviewed before production use"*).
6. Thread is saved to `ai_conversations` / `ai_messages` in PGlite so authorized project members can list, reopen, rename, or delete conversations later.
7. **Error State**: If Gemini rate limit, daily quota, or upstream timeout occurs, UI shows a clear banner without losing the user's unsent prompt.

---

### Flow 6: Team Collaboration & Live Notifications
**Actors**: Project Admin, Developer, Project Manager

1. Admin opens **Project -> Team** and generates a single-use **Invite Link** (`/invite/:token`) for `Viewer` or `Member` (optionally emailed if SMTP is configured).
2. Teammate joins via invite link.
3. On a Task or Bug, PM writes a comment: `"@rahul can we prioritize this before Friday's demo?"` using `@username` autocomplete.
4. Backend parses `@rahul` against `users.username`, verifies project membership, stores the sanitized comment, logs an `activity_logs` entry, inserts a `notifications` record, and emits an event over **`GET /api/v1/events/stream` (SSE)**.
5. `rahul` sees the unread badge increment in real time on the topbar Notification Bell (and in `/notifications`), clicks it, marks it read, and navigates directly to the exact Task/Bug drawer.

---

### Flow 7: DevOps Center — CI/CD Monitoring, AI Failure Analysis & Automated VPS Deployments
**Actors**: Developer / Tech Lead / PM

```mermaid
flowchart TD
    A["Developer Pushes Code to GitHub"] --> B["GitHub Actions CI/CD"]
    B --> C{"Workflow Result?"}
    C -- "Failed" --> D["Project Webhook -> /api/v1/webhooks/github/:projectId"]
    D --> E["SSE Push -> DevOps Center Failed Run + Notification"]
    E --> F["Developer Clicks 'Diagnose Failure with AI'"]
    F --> G["Safe Bounded Log Fetch -> Gemini Remediation"]
    C -- "Passed" --> H["Build Docker Image -> Push GHCR -> Deploy Ubuntu VPS"]
    H --> I["Deploy Step -> Signed /api/v1/webhooks/deploy/:projectId"]
    I --> J["SSE Push -> DevOps Center Production Status & Commit SHA"]
```

1. Developer pushes to `main` or opens a PR on GitHub.
2. GitHub triggers configured GitHub Actions workflow (`lint`, `typecheck`, `test`, `docker build & push to GHCR`, `deploy to Ubuntu VPS`).
3. GitHub sends `push`, `pull_request`, or `workflow_run` webhook to `POST /api/v1/webhooks/github/:projectId`.
4. Express verifies `X-Hub-Signature-256` against the **raw request body** using the project's decrypted webhook secret *before* parsing payload data, checks `X-GitHub-Delivery` for idempotency, persists updates in PGlite, auto-links matching `DF-<n>` issues, and pushes live updates to connected clients via **SSE** (`< 10s`).
5. **If Build Fails**:
   - DevOps Center flags the run as `Failed` (and notifies project members via SSE).
   - Developer opens the failed run in DevFlow and clicks **`Diagnose Failure with AI`** (`POST /api/v1/ai/ci-diagnose`; disabled/hidden for `Viewer`).
   - Backend safely fetches bounded job/step logs (validated redirect host + size cap, truncated to token limit), queries Gemini, and displays root-cause remediation.
6. **If Build Passes & Deploys**:
   - GitHub Actions deploys the `node:22-slim` container on Ubuntu VPS behind Nginx, verifies `/api/v1/health`, and emits a signed deployment status payload to `POST /api/v1/webhooks/deploy/:projectId`.
   - DevOps Center & Dashboard SSE-update immediately to show `Production: Active` with commit SHA, deployer, and timestamp.
7. **`[v1.1]` Manual Dispatch**: Authorized Member/Admin triggers `workflow_dispatch` directly from the DevOps Center UI.

---

### Flow 8: PWA Install, Offline Fallback & Logout Security
**Actors**: Mobile / Desktop User

1. Browser detects valid Web App Manifest + Service Worker; user installs DevFlow to desktop dock or mobile home screen (using locally bundled `Inter` and `JetBrains Mono` fonts for consistent offline typography).
2. When user loses internet connectivity:
   - Service Worker serves cached app shell and previously cached read-only Project/Task/Bug views (`auth`, `ai`, `events`, and `webhooks` routes remain `NetworkOnly`).
   - Subtle amber top banner displays: `"You are offline — showing cached data. Editing and AI features require connection."`
   - Mutating buttons (`Save`, `Ask AI`) disable gracefully with an offline tooltip.
3. When user clicks **Sign Out**, client clears all Workbox private API `CacheStorage` entries and TanStack Query caches so no private project data persists for subsequent users on shared machines.
