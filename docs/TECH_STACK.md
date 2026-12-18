# DevFlow — Technology Stack & Architecture

## 1. System Architecture Overview

DevFlow is structured as a modular, containerized **Single-Node Full-Stack Web Application & PWA** designed for rapid development, low operational cost, and clean future scalability.

```mermaid
flowchart TB
    User["Developer / PM Browser & PWA"] -->|HTTPS / SSE| Nginx["Nginx Reverse Proxy + TLS (Ubuntu VPS)"]
    Nginx -->|"Static Assets & /api/v1/*"| App["Node.js (node:22-slim) + Express Container"]
    App -->|"Drizzle ORM (WASM SQL)"| PGlite[("PGlite Volume (/app/data/pglite)")]
    App -->|"HTTPS SDK / SSE Stream"| Gemini["Google Gemini API"]
    App -->|REST API| GitHub["GitHub API"]
    GitHub -->|"HMAC Signed Webhooks (/api/v1/webhooks/github/:projectId)"| Nginx
    GHA["GitHub Actions CI/CD"] -->|"Push Image to GHCR & SSH Deploy"| VPS["Ubuntu VPS"]
```

---

## 2. Layer-by-Layer Stack & Responsibilities

### 2.1 Frontend Layer
- **React 18+ + TypeScript + Vite**: Fast HMR development, strict static typing, tree-shaken production builds.
- **Tailwind CSS + shadcn/ui (Radix UI primitives + Lucide Icons)**:
  - Verify exact compatibility between the selected **Tailwind CSS** version and **`shadcn/ui`** before scaffolding, and **pin exact dependency versions** in `package.json` + lockfile (`package-lock.json` / `pnpm-lock.yaml`).
- **Markdown & Code Rendering**:
  - `react-markdown` + `rehype-sanitize` (strict XSS prevention), `@tailwindcss/typography`, and `shiki` (or `highlight.js`) for syntax-highlighted code blocks.
- **Client State & Data Fetching**:
  - **TanStack Query (React Query)**: Server-state caching, optimistic Kanban updates, pagination, and SSE invalidation hooks.
  - **React Router**: Clean URL routing for global views (`/dashboard`, `/projects`, `/ai`, `/notifications`, `/settings`) and `/projects/:projectId/*`.
  - **Drag & Drop**: `@dnd-kit/core` + `@dnd-kit/sortable` (accessible keyboard + pointer Kanban interactions with touch drag-handle support).
- **PWA Layer (`vite-plugin-pwa` / Workbox)**:
  - Generates `manifest.webmanifest` (`192x192`, `512x512`, `maskable` icons, `theme_color: #090B10`) and Service Worker.
  - Precaches static app shell (`JS`, `CSS`, `icons`, `fonts`).
  - Uses `NetworkFirst` caching **only** for safe read-only `GET /api/v1/projects*`, `tasks*`, and `bugs*` endpoints.
  - **Mandatory `NetworkOnly` Routes**: `/api/v1/auth/*`, `/api/v1/ai/*`, `/api/v1/events/*`, and `/api/v1/webhooks/*` MUST NEVER be cached by the Service Worker.
  - **Logout Purge**: On sign-out, client clears all Workbox API `CacheStorage` buckets and resets the TanStack Query cache.

### 2.2 Backend Layer
- **Node.js (LTS 22 on `node:22-slim` Debian glibc) + Express + TypeScript**:
  - `node:22-slim` avoids Alpine/musl native build incompatibilities for PGlite WASM and crypto/hashing packages.
  - All API routes are standardized under **`/api/v1/*`**:
    - Auth: `/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/logout`, `/api/v1/auth/me`
    - Core PM: `/api/v1/projects/*`, `/api/v1/tasks/*`, `/api/v1/bugs/*`, `/api/v1/milestones/*`
    - AI: `/api/v1/ai/chat` (SSE streaming), `/api/v1/ai/task-breakdown`, `/api/v1/ai/bug-diagnose`, `/api/v1/ai/ci-diagnose`, `/api/v1/ai/conversations*`
    - Real-time Events: `GET /api/v1/events/stream` (authenticated SSE channel pushing live notification & DevOps webhook updates within `< 10s`)
    - Webhooks: `POST /api/v1/webhooks/github/:projectId`, `POST /api/v1/webhooks/deploy/:projectId`
    - Health: `GET /api/v1/health` (verifies Express + PGlite connectivity)
- **Validation, Auth & Security Middleware**:
  - **Zod**: Shared request/response validation schemas.
  - **Helmet**: Security HTTP headers (CSP, `X-Content-Type-Options: nosniff`, Frameguard).
  - **express-rate-limit**: Protects `/api/v1/auth/*` and `/api/v1/ai/*` endpoints.
  - **CORS & CSRF**: Strict `APP_ORIGIN` CORS + explicit `Origin`/`Referer` verification middleware on all cookie-authenticated mutating `/api/v1/*` routes (excluding external webhook paths).
  - **Authentication**: `crypto.scrypt` (Node built-in) or `argon2` password hashing + JWT stored in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies, paired with `users.token_version` checked against DB/cache for immediate logout and role-change revocation.

### 2.3 Database Layer: PGlite + Drizzle ORM
- **Engine**: `@electric-sql/pglite` — PostgreSQL compiled to WebAssembly running embedded inside the Node.js Express process with persistent filesystem storage (`/app/data/pglite`).
- **ORM & Migrations**: **Drizzle ORM (`drizzle-orm/pglite`)** with standard PostgreSQL DDL (`UUID`, `JSONB`, `TIMESTAMPTZ`, foreign keys, indexes) and sequential migrations executed on startup before accepting HTTP traffic.
- **Mandatory PGlite Production Rules**:
  1. **Single-Process Lock**: Only **one** Express container may mount `/app/data/pglite` at a time. Never run multi-replica horizontal scaling or concurrent CLI tools against a live PGlite directory.
  2. **Graceful Shutdown**: Register `SIGTERM` and `SIGINT` handlers that stop accepting new requests, close active SSE/HTTP sockets cleanly, execute `await pglite.close()`, and exit cleanly before container termination.
  3. **Safe Backup & Restore Validation**:
     - **NEVER** copy or `tar` a live `/app/data/pglite` directory while Express writes are active.
     - Run scheduled automated backups using a supported PGlite mechanism (`pg.dumpDataDir()` in a maintenance window with bounded DB size, or a brief automated quiesce/stop-snapshot-restart window) rotated on a retention schedule (e.g., 7 daily + 4 weekly backups).
     - Validate backups periodically by extracting and opening the backup against a disposable PGlite instance in CI/staging.
  4. **Data Retention & Event-Loop Protection**:
     - Cap stored CI failure log excerpts (e.g., last 200 lines / 32 KB) and prune aged `webhook_deliveries` / historical raw DevOps payloads (e.g., > 60–90 days) to prevent WASM memory/OOM spikes and event-loop stalls.
     - Index all foreign keys, `issue_key`, `status`, and `created_at` columns used in feeds and filters.
  5. **Future Migration Path**: Drizzle ORM + standard PostgreSQL DDL allows migrating to external managed PostgreSQL later by swapping the `PGlite` driver for `pg` / `postgres.js`.

### 2.4 AI Layer: Google Gemini API
- **SDK**: Official `@google/genai` Node.js SDK executed exclusively on the backend.
- **Model Configuration**:
  - Model ID is configured via **`GEMINI_MODEL`** environment variable (never hardcoded to a potentially obsolete model ID).
  - Verify the currently supported Gemini model IDs against official Gemini API documentation immediately prior to Phase 3 implementation.
- **Capabilities & Endpoints**:
  - `POST /api/v1/ai/chat` (SSE streaming): General coding assistant, debugging, code explanation, PR/commit drafting.
  - `POST /api/v1/ai/task-breakdown`: Structured JSON output (`responseMimeType: "application/json"` + schema) proposing 3–8 subtasks.
  - `POST /api/v1/ai/bug-diagnose`: Structured root-cause + fix analysis from bug details & stack trace.
  - `POST /api/v1/ai/ci-diagnose`: Failure summary & remediation from failed GitHub Actions step logs.
- **Safety, Cost & Quota Controls**:
  - Enforce configurable **per-user daily AI request quotas** (`.env`: `AI_DAILY_USER_QUOTA`) plus `express-rate-limit`.
  - Truncate oversized stack traces / CI logs to a safe token budget before sending to Gemini.
  - Frame untrusted repo/CI/issue text cleanly inside system-separated prompt boundaries to mitigate prompt injection.
  - Never include decrypted GitHub PATs, webhook secrets, or user credentials in prompts.

### 2.5 Version Control & DevOps Integrations
- **GitHub REST API (`@octokit/rest`)**: Fetch repo metadata, commits, pull requests, workflow runs (`v1.0`; `workflow_dispatch` in `v1.1`).
- **GitHub Log Retrieval Safety**: Downloading failed Actions `.zip` logs follows GitHub redirects only to allowlisted GitHub/Azure blob domains and enforces a strict archive & uncompressed size cap (preventing SSRF and zip-bomb OOM).
- **Project-Scoped Webhooks**:
  - `POST /api/v1/webhooks/github/:projectId`: Reads raw request bytes (`express.raw`) and verifies `X-Hub-Signature-256` against the project's decrypted `webhook_secret_enc` (`crypto.timingSafeEqual`) **before parsing or trusting any JSON payload field**. Deduplicates deliveries using `X-GitHub-Delivery` stored in `webhook_deliveries`.
  - `POST /api/v1/webhooks/deploy/:projectId`: Signed shared-secret webhook reporting `Staging` / `Production` deployment status from CI/CD.
- **Issue Key Auto-Linking**: Regex parser detects project issue keys (e.g., `DF-14`) in commit messages, branch names, and PR titles to link GitHub activity to Tasks/Bugs in `issue_github_links`.

### 2.6 Containerization, CI/CD & Production Hosting
- **Docker (`node:22-slim`)**:
  - Multi-stage `Dockerfile`: Stage 1 builds Vite frontend + TypeScript backend; Stage 2 runs `node:22-slim` as non-root user.
  - `docker-compose.yml` mounts `pglite_data:/app/data/pglite`, defines explicit memory limits (e.g., `mem_limit: 1536m`), configures `stop_grace_period: 30s` for clean PGlite close, and configures `HEALTHCHECK` against `GET /api/v1/health`.
- **GitHub Actions CI/CD -> GHCR -> Ubuntu VPS**:
  - **On PR / Push**: Typecheck (`tsc --noEmit`), Lint, Unit/Integration Tests, Docker build verification.
  - **On Push to `main`**: Build & push tagged image to **GitHub Container Registry (GHCR)**; SSH into Ubuntu VPS, pull prebuilt image, stop existing container cleanly (`docker compose down` so only one process touches PGlite), start updated container (`docker compose up -d`), poll `/api/v1/health`, and emit signed deployment webhook to `/api/v1/webhooks/deploy/:projectId`.
- **Ubuntu VPS Resource Baseline & Nginx**:
  - **Recommended VPS Minimum**: `2 vCPU`, `2 GB RAM` (4 GB preferred if running additional services), `20 GB SSD` with UFW firewall (`22`, `80`, `443` open; Express bound to `127.0.0.1`).
  - **Nginx Reverse Proxy**:
    - TLS termination via Let's Encrypt (`certbot`).
    - Serve static Vite build (or proxy cleanly) with `Cache-Control: no-cache, no-store, must-revalidate` on `/sw.js` and `/index.html`, and `immutable, max-age=1y` on hashed `/assets/*`.
    - On `/api/v1/ai/chat` and `/api/v1/events/stream`: `proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 180s;` (paired with `X-Accel-Buffering: no` from Express) for instant SSE delivery.
    - `client_max_body_size 5m;` and security headers (`HSTS`, `X-Content-Type-Options: nosniff`).

---

## 3. Security Architecture Summary

| Threat Surface | Mitigation |
| :--- | :--- |
| Leaked Gemini API Key / Quota Abuse | Backend-only env key + `express-rate-limit` + per-user daily AI quota |
| Leaked GitHub Tokens in DB | Encrypted at rest using `AES-256-GCM` with `ENCRYPTION_KEY` env secret |
| Spoofed / Replayed Webhooks | Project-scoped URL + raw-body HMAC-SHA256 (`timingSafeEqual`) before JSON parsing + `X-GitHub-Delivery` idempotency |
| GitHub Log SSRF / Zip Bomb | Redirect host allowlist + max archive/uncompressed byte limit |
| CSRF / Stale Cookie Sessions | `httpOnly` `SameSite=Lax` cookie + `Origin`/`Referer` check + `users.token_version` revocation |
| Shared-Device PWA Data Leak | `NetworkOnly` on `/auth/*`, `/ai/*`, `/events/*`; purge Workbox `CacheStorage` + React Query on logout |
| XSS in Markdown / AI Output | Sanitized Markdown rendering (`rehype-sanitize`), strict CSP |
| Unauthorized Project Access | Server-side RBAC middleware verifying `project_members` role on every `/api/v1/*` request |

---

## 4. Remaining Open Decisions

1. **Exact Dependency Version Pinning**: Verify compatible exact versions for `tailwindcss` (`v3.4.x` vs `v4.x`), `shadcn/ui`, `drizzle-orm`, `@electric-sql/pglite`, and `@google/genai` during Phase 1 initialization and lock them in `package.json` / lockfile.
2. **Verified `GEMINI_MODEL` Value**: Confirm the active production-supported Gemini model IDs before configuring `.env.example` in Phase 3.
