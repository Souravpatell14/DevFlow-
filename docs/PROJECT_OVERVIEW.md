# DevFlow — Project Overview

## 1. Executive Summary

**DevFlow** is an AI-powered Project Management and DevOps platform designed to unify the software development lifecycle into a single, cohesive workspace. Instead of switching between separate tools for task boards, bug trackers, AI coding chats, team discussions, GitHub repositories, and CI/CD pipelines, developers and project managers can plan, build, debug, collaborate, and monitor software delivery from one dark-themed, responsive Progressive Web App (PWA).

---

## 2. Problem Statement

Modern software development—even for small teams, indie builders, and students—is fragmented across disconnected tools:

1. **Context Switching Overhead**: Developers jump constantly between Kanban boards (Trello/Linear/Jira), issue trackers, AI chat tabs, GitHub PRs, and CI/CD logs. Context gets lost at every boundary.
2. **Disconnected AI Assistance**: Generic AI chat tools lack awareness of the specific project, task requirements, bug reproduction steps, or failing CI/CD logs, forcing users to copy-paste context manually.
3. **Heavyweight Enterprise Tooling**: Existing enterprise suites are over-engineered, expensive, and slow for student developers, solo builders, and agile small teams.
4. **Opaque Delivery Status for Non-Ops Stakeholders**: Project managers and student team leads struggle to connect day-to-day tasks and bugs with actual Git commits, pull requests, build status, and server deployments.

---

## 3. Product Vision

> **"One unified, AI-native command center where software moves smoothly from idea to task, code, bug fix, and live deployment."**

DevFlow bridges planning, AI-assisted engineering, collaboration, and DevOps visibility without becoming a bloated IDE or an enterprise bureaucracy tool.

---

## 4. Goals & Objectives

### Product Goals
- **Unified Workflow**: Centralize project planning, task boards, bug tracking, AI coding help, team activity, and GitHub/CI/CD status in a single application.
- **Context-Aware AI**: Embed Gemini-powered assistance directly inside tasks, bugs, CI failures, and a dedicated coding assistant workspace.
- **Fast, Modern Developer Experience**: Deliver a keyboard-friendly, dark-first, accessible SaaS interface that works smoothly across desktop, tablet, and mobile (including installable PWA support).
- **Lightweight Self-Hostable Architecture**: Run cleanly on a single Ubuntu VPS using Docker, Nginx, Node.js/Express, and embedded PGlite with minimal operational overhead.

### Measurable Success Criteria (Post-Launch Targets)
- **Onboarding Speed**: A new developer can register, create a project, link a GitHub repository, and generate initial tasks in **under 3 minutes**.
- **AI Utility**: At least **60%** of active projects use AI-assisted task breakdown, bug triage/fix suggestions, or the AI Coding Assistant weekly.
- **Delivery Visibility**: **100%** of linked GitHub workflow runs and deployment webhooks reflect in the DevOps Center via Server-Sent Events (SSE) within **10 seconds** of webhook receipt.
- **Application Responsiveness**: Core dashboard and Kanban views render initial shell in **< 1.5s** on broadband and maintain smooth 60fps UI interactions.

---

## 5. Target Users & Personas

| Persona | Profile | Primary Pain Points | How DevFlow Helps |
| :--- | :--- | :--- | :--- |
| **Student Developer** | CS/engineering students building capstones, hackathons, or coursework in groups of 1–5 | Juggling GitHub, Discord, docs, and AI chat; unclear task ownership; intimidated by CI/CD | Guided project/task boards, AI task breakdown & code explanations, clear GitHub build status in one place |
| **Individual / Indie Developer** | Solo full-stack builders shipping side projects, SaaS MVPs, or freelance work | Enterprise PM tools feel bloated; loses track of bugs and deployment health across repos | Lightweight Kanban + bug tracker + context-aware Gemini assistant + VPS/CI status dashboard |
| **Small Development Team** | Startup or agile engineering squads (2–15 developers) | Fragmented task-to-PR traceability; slow bug triage; repeated questions about build status | Shared boards, `@mentions`, auto-linked commits/PRs, role-based access, live activity feed |
| **Project Manager / Tech Lead** | Leads overseeing delivery timelines, blockers, and release readiness | Must ask devs for status updates or parse raw GitHub Actions logs | High-level Dashboard KPIs, bug severity trends, milestone progress, and DevOps deployment status |

---

## 6. Core Modules at a Glance

1. **Dashboard** — Personalized command center showing project health, assigned tasks, critical bugs, recent AI sessions, CI/CD & deployment status, and team activity.
2. **Project Management** — Project creation, repository linking, lightweight milestones, team membership, and role-based permissions.
3. **Task Management** — Kanban board and list view with priorities, labels, assignees, due dates, auto-linked GitHub PRs/commits, and AI subtask generation.
4. **Bug Tracking** — Structured defect management (severity, status, steps to reproduce, environment, expected/actual behavior, pasted logs/image URLs) with AI root-cause and fix suggestions.
5. **AI Coding Assistant** — Contextual Gemini-powered workspace supporting code generation, explanation, debugging, refactoring suggestions, commit/PR drafting, and CI failure analysis.
6. **Team Collaboration** — Signed invite links, RBAC, threaded comments with `@mentions`, project activity streams, and live in-app notifications.
7. **DevOps Center** — GitHub repository integration, commit/PR tracking, GitHub Actions workflow monitoring (manual `workflow_dispatch` in v1.1), and Ubuntu VPS/Nginx/Docker deployment status tracking.

---

## 7. System Boundaries & Architectural Realism

To keep the MVP secure, reliable, and achievable:
- **Not a Cloud IDE**: DevFlow provides AI code generation, explanation, diff previews, and snippet copying—not a browser-based terminal or live file-system code editor replacing VS Code.
- **Observational + Webhook-Driven DevOps (v1.0)**: The DevOps Center integrates with GitHub APIs/project-scoped webhooks and signed deployment webhooks from the Ubuntu VPS CI/CD pipeline; it does not expose arbitrary remote shell access to the host server. Manual `workflow_dispatch` triggers follow in v1.1.
- **Single-Node Embedded Database (v1.0)**: Using **PGlite** (PostgreSQL-in-WASM inside the Node.js process via Drizzle ORM) enables zero-external-DB deployment on a single Ubuntu VPS while preserving standard PostgreSQL SQL for a clean future migration to managed PostgreSQL if horizontal scaling is needed.

---

## 8. Cross-Cutting Considerations

- **Security**: Server-side-only Gemini API key handling with configurable daily quotas, AES-256-GCM encryption for user GitHub tokens, raw-body HMAC-SHA256 verification and delivery ID idempotency on project-scoped GitHub webhooks, `httpOnly` cookie/JWT auth with session revocation and CSRF origin checks, RBAC enforcement on all `/api/v1/*` routes, and PWA logout cache purging.
- **Scalability**: PGlite limits single-node runtime to one Node.js backend container (`node:22-slim`) mounting the persistent data volume with graceful `SIGTERM`/`SIGINT` shutdown, log retention caps, and Drizzle ORM abstraction for future PostgreSQL migration.
- **Deployment**: Multi-stage Docker build pushed to GHCR by GitHub Actions, pulled onto an Ubuntu VPS behind Nginx with TLS (Let's Encrypt), SSE-compatible proxy rules (`proxy_buffering off`), and safe automated PGlite backups (never copying a live active directory).

---

## 9. Remaining Open Decisions

1. **Workspace Tenancy & Public Sign-Up Policy**: Confirm whether the first public deployment runs with open self-registration (`ALLOW_PUBLIC_SIGNUP=true`) for multi-team SaaS usage or restricted (`ALLOW_PUBLIC_SIGNUP=false`) for private self-hosted teams.
2. **Gemini Model & Quota Defaults**: Verify the currently supported Gemini model IDs at implementation kickoff (configure via `GEMINI_MODEL` env var, never hardcoded) and finalize default daily per-user AI request quota values.
3. **Tailwind CSS Version Pin**: Confirm exact Tailwind CSS (`v3` vs `v4`) and `shadcn/ui` CLI compatibility before locking `package.json` dependencies in Phase 1.
