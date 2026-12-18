# DevFlow

An AI-powered Project Management and DevOps platform that unifies project planning, task boards, bug tracking, Gemini-assisted coding, team collaboration, and GitHub CI/CD + deployment visibility in a single dark-first Progressive Web App (PWA).

> **Project Status**: Core full-stack workspace implemented across Phases 1–11 (Auth & RBAC, Projects/Milestones/Kanban Tasks, Bug Tracker, Collaboration & SSE, Gemini AI Assistant, GitHub Integration & Signed Webhooks, CI/CD & Docker configs, PWA). See [ROADMAP.md](ROADMAP.md) and [PROGRESS.md](PROGRESS.md).

---

## Core Modules

1. **Dashboard** — KPI summary cards, My Work queue, DevOps health strip, and live activity timeline.
2. **Project Management** — Project CRUD, atomic issue keys, lightweight milestones, and GitHub repository linking.
3. **Task Management** — 5-column Kanban board (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`), list view, filters, and AI subtask breakdown.
4. **Bug Tracking** — Structured defect reporting, lifecycle tracking, and AI root-cause diagnosis.
5. **AI Coding Assistant** — Contextual Gemini workspace and slide-over drawer with SSE streaming and saved project history.
6. **Team Collaboration** — Role-based access control (`Owner/Admin`, `Member`, `Viewer`), signed invite links, threaded `@username` comments, and live notifications.
7. **DevOps Center** — GitHub commits/PRs, Actions workflow monitoring, AI CI failure diagnosis, and Ubuntu VPS deployment status tracking.

---

## Approved Technology Stack

- **Frontend**: React 18+, Vite, TypeScript, Tailwind CSS, `shadcn/ui` (Radix UI + Lucide Icons), TanStack Query, React Router, `@dnd-kit`, `vite-plugin-pwa` (Workbox)
- **Backend**: Node.js 22 (`node:22-slim`), Express, TypeScript, Zod, Helmet, SSE (`/api/v1/events/stream` & `/api/v1/ai/chat`)
- **Database**: PGlite (`@electric-sql/pglite`) + Drizzle ORM (`drizzle-orm/pglite`)
- **AI**: Google Gemini API (`@google/genai`, backend-only proxy)
- **Version Control & CI/CD**: Git, GitHub REST API & project-scoped HMAC webhooks, GitHub Actions -> GHCR
- **Deployment**: Docker + Docker Compose, Ubuntu VPS, Nginx reverse proxy with TLS & SSE support

---

## Documentation (`docs/`)

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [Product Requirements Document (PRD)](docs/PRD.md)
- [MVP Scope & Release Prioritization](docs/MVP_SCOPE.md)
- [User Flows](docs/USER_FLOWS.md)
- [UI/UX Guidelines](docs/UI_UX_GUIDELINES.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Screen Specifications](docs/SCREEN_SPECIFICATIONS.md)
- [Responsive Design Specification](docs/RESPONSIVE_DESIGN.md)
- [Technology Stack & Architecture](docs/TECH_STACK.md)
- [Acceptance Criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Production Deployment & Operations Guide](docs/DEPLOYMENT.md)

---

## Local Development

```bash
cp .env.example .env
npm install
npm run dev:backend   # Starts Express + PGlite on http://localhost:4000
npm run dev:frontend  # Starts Vite React SPA on http://localhost:5173
```

## Verification Gate

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Docker Production Stack

```bash
docker compose build
docker compose up -d
```
