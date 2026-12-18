# DevFlow — MVP Scope & Release Prioritization

## 1. Release Philosophy

The DevFlow **v1.0 MVP** delivers **one complete, reliable end-to-end developer loop** without over-engineering:

> **Plan Project -> Break Down Tasks (with AI) -> Track & Fix Bugs -> Collaborate -> Monitor GitHub & Automated VPS Deployments.**

Every feature in **v1.0** is small enough for a focused build cycle, hardened for deployment on a public Ubuntu VPS, and cohesive across all 7 modules. High-value UX/convenience enhancements are cleanly staged into **v1.1**.

---

## 2. Release & Priority Tiers

- **`v1.0` (MVP Launch)**: Essential `P0` core capabilities plus **Milestones**, **Auto-linking Commits/PRs**, and **automatic CI/CD** (GitHub Actions -> GHCR -> Ubuntu VPS).
- **`v1.1` (Post-MVP Polish)**: **GitHub OAuth login**, **binary screenshot uploads**, **manual `workflow_dispatch` trigger**, **Global Command Palette (`Cmd/Ctrl + K`)**, and **Bug-to-Task linking**.
- **`v2+ / Out of Scope`**: Explicitly deferred to protect delivery velocity, security boundaries, and PGlite simplicity.

---

## 3. Feature Scope Matrix

### Authentication, PWA & Shell
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Email + Password Sign Up / Sign In / Sign Out (`httpOnly` JWT + session revocation) | **v1.0** | P0 | Baseline secure multi-user access |
| Responsive Dark-Only App Shell (Sidebar, Topbar, Mobile Nav) | **v1.0** | P0 | Required across desktop, tablet, mobile |
| Installable PWA + Offline Read-Only App Shell + Logout Cache Purge | **v1.0** | P0 | Core tech stack & shared-device security requirement |
| Live SSE Event Stream (`/api/v1/events/stream`) for Notifications & DevOps | **v1.0** | P0 | Meets `< 10s` real-time visibility SLA |
| Global Command Palette (`Cmd/Ctrl + K`) for quick nav & search | **v1.1** | P1 | Keyboard DX polish built atop v1.0 search APIs |
| GitHub OAuth Sign-In | **v1.1** | P1 | Convenient SSO; email/password + encrypted PAT covers v1.0 |
| Two-Factor Authentication (2FA/TOTP), Enterprise SSO/SAML, Light Theme | **v2+** | Out of Scope | Enterprise/non-MVP scope |

### 1. Dashboard
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Summary KPI Cards (Projects, My Tasks, Open Bugs, CI Health) | **v1.0** | P0 | Core executive & dev overview |
| "My Work" Assigned Tasks & Bugs Queue | **v1.0** | P0 | Daily driver landing experience |
| Recent Activity Timeline (project-scoped, SSE updated) | **v1.0** | P0 | Keeps solo devs & teams aligned |
| Quick Create Actions (`+ Task`, `+ Bug`, `Ask AI`, `+ Project`) | **v1.0** | P0 | Reduces clicks on login |
| Customizable Drag-and-Drop Dashboard Widgets / Burndown Charts | **v2+** | Out of Scope | Defer to v2 analytics |

### 2. Project Management
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Project CRUD (Name, Unique Key e.g. `DF`, Description, Tech Stack, Status) | **v1.0** | P0 | Foundation for all modules |
| Project Overview & Member Roster | **v1.0** | P0 | Basic project visibility |
| GitHub Repo Link (`owner/repo`, encrypted PAT, project-scoped webhook) | **v1.0** | P0 | Enables DevOps Center & PR linking |
| Lightweight Milestones (Title, Target Date, % Complete) | **v1.0** | P0/Included | Included in v1.0 for PM and student sprint tracking |
| Sprint Capacity, Story Points, Gantt Charts, Project Templates | **v2+** | Out of Scope | Heavyweight PM features; defer to v2 |

### 3. Task Management
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Kanban Board (5 fixed columns: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) | **v1.0** | P0 | Primary developer workflow |
| Accessible List/Table View + Search & Filters | **v1.0** | P0 | Essential for keyboard/mobile & triage |
| Task CRUD + Priority, Assignee, Labels, Due Date, Subtask Checklist | **v1.0** | P0 | Core task metadata with atomic `DF-<n>` keys |
| AI Subtask Breakdown ("Generate Subtasks with AI") | **v1.0** | P0 | Signature AI-native PM feature |
| Auto-link Commits/PRs mentioning Issue Key (e.g. `DF-14`) | **v1.0** | P0/Included | Included in v1.0 via GitHub webhook parser |
| Custom Kanban Columns, WIP Limits, Task Dependencies | **v2+** | Out of Scope | Defer to v2 |

### 4. Bug Tracking
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Dedicated Bug List & Detail View | **v1.0** | P0 | Core module requirement |
| Structured Bug Fields (Severity, Status lifecycle, Steps, Expected/Actual, Env, Stack Trace, Image URLs) | **v1.0** | P0 | Differentiates bugs from generic tasks |
| AI Root-Cause & Fix Diagnosis ("Analyze with AI") | **v1.0** | P0 | High-value Gemini integration |
| Bug-to-Task Relational Linking | **v1.1** | P1 | Explicit cross-linking deferred to v1.1 |
| Binary Screenshot Upload to Local Disk (`/data/uploads`, max 2–5 MB) | **v1.1** | P1 | v1.0 supports pasted logs & Markdown image URLs |
| Automated Crash Ingestion SDK (Sentry clone) | **v2+** | Out of Scope | Defer to v2 |

### 5. AI Coding Assistant
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Contextual Gemini Chat Workspace (`/ai`) + Slide-over Drawer | **v1.0** | P0 | Core AI workspace |
| Streaming Responses (`POST /api/v1/ai/chat` SSE) + Syntax-Highlighted Copyable Code Blocks | **v1.0** | P0 | Modern AI UX expectation |
| Context Pre-loading from Task, Bug, or Failed CI Run | **v1.0** | P0 | Eliminates manual copy-paste |
| Saved Conversation History per Project/Item | **v1.0** | P0 | Enables team reuse of AI solutions |
| Prompt Shortcuts (Explain, Debug, Generate Tests, Draft Commit/PR) + Daily Quotas | **v1.0** | P0 | Discoverability & cost guardrail |
| Autonomous Repo Editing / Opening PRs Directly / Cloud Terminal | **v2+** | Out of Scope | Security & complexity risk |

### 6. Team Collaboration
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Role-Based Access Control (`Owner/Admin`, `Member`, `Viewer`) | **v1.0** | P0 | Safe team sharing |
| Signed Single-Use Invite Links (`/invite/:token`; optional SMTP) | **v1.0** | P0 | Zero-dependency team onboarding |
| Threaded Markdown Comments + `@username` Mentions on Tasks & Bugs | **v1.0** | P0 | Core async collaboration |
| In-App Notification Center (`/notifications` + Bell) & Live Activity Feed | **v1.0** | P0 | Surfaces mentions, assignments & CI alerts |
| Live WebSocket Cursors, Video/Voice Huddles, Web Push, Slack/Discord Bots | **v2+** | Out of Scope | Defer to v2 |

### 7. DevOps Center
| Feature | Release | Priority | Rationale |
| :--- | :---: | :---: | :--- |
| Linked GitHub Repo Summary, Recent Commits & Open PRs | **v1.0** | P0 | Core DevOps visibility |
| GitHub Actions Workflow Runs List (via Project-Scoped Webhook + Sync) | **v1.0** | P0 | Real-time build health |
| AI Failure Log Diagnosis for Failed Workflow Runs | **v1.0** | P0 | Unifies AI + DevOps |
| Automated CI/CD Pipeline (GitHub Actions -> GHCR -> Ubuntu VPS) + Deployment Status Tracker | **v1.0** | P0/Included | Connects code to live Ubuntu VPS status |
| Manual `workflow_dispatch` Trigger from UI (Admin/Member) | **v1.1** | P1 | Deferred from v1.0 to keep v1.0 observational + webhook-driven |
| In-Browser SSH Terminal, Kubernetes Dashboard, VPS CPU/RAM Agent | **v2+** | Out of Scope | Out of boundary; high security risk |

---

## 4. Explicit Out-of-Scope Summary (v1.0 & v1.1 Guardrails)

To prevent scope creep, DevFlow **explicitly excludes** prior to v2+:
1. Full browser-based code editor / cloud IDE / remote SSH terminal.
2. Autonomous AI agents pushing commits directly to GitHub branches.
3. Multi-node horizontal clustering (PGlite runs single-process on the Ubuntu VPS).
4. Billing, Stripe subscriptions, and enterprise SSO/SAML.
5. Native iOS/Android app store binaries (handled via responsive PWA instead).
6. Real-time collaborative rich-text document editing (Notion/Google Docs clone).

---

## 5. Recommended v1.0 Build Phases

1. **Phase 1 — Foundation, Auth & PGlite**: Repo setup, `node:22-slim` Docker + Drizzle ORM + PGlite schema, graceful `SIGTERM` shutdown, Express `/api/v1/*` skeleton, Auth + CSRF + RBAC, dark App Shell + PWA manifest/cache purge.
2. **Phase 2 — Core PM & Collaboration**: Projects, Milestones, Tasks (Kanban + List, atomic `DF-<n>` keys), Bugs (Write/Preview Markdown, lifecycle), Comments (`@username`), SSE Notifications, Dashboard.
3. **Phase 3 — Gemini AI Integration**: Server-side Gemini proxy (`GEMINI_MODEL` env-configurable, daily quotas) with SSE streaming, AI Coding Assistant, AI Task Breakdown, AI Bug Diagnosis.
4. **Phase 4 — DevOps Center & Automated Production CI/CD**: Project-scoped HMAC GitHub webhooks + idempotency, issue-key auto-linking, Actions monitor + safe bounded failure diagnosis, GitHub Actions -> GHCR -> Ubuntu VPS + Nginx deploy pipeline + safe automated PGlite backup cron.

---

## 6. Remaining Open Decisions

1. **Public Sign-Up Policy**: Confirm default value for `ALLOW_PUBLIC_SIGNUP` (`true` vs `false`) for initial deployment.
2. **Verified Gemini Model ID**: Verify the currently supported default `GEMINI_MODEL` value right before starting Phase 3 implementation.
