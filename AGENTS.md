# DevFlow — Engineering Agent Guidelines (`AGENTS.md`)

## 1. Repository & Stack Rules

- **Do Not Restart or Rescaffold**: Continue strictly from the existing `frontend/` + `backend/` npm workspaces.
- **Approved Stack Only** (`docs/TECH_STACK.md`):
  - **Frontend**: React 19, Vite 8, TypeScript, Tailwind CSS v4, `shadcn/ui`-compatible primitives, TanStack Query, React Router, `@fontsource/inter`, `@fontsource/jetbrains-mono`.
  - **Backend**: Node.js 22 (`node:22-slim` in prod), Express 5, TypeScript, Zod, Helmet, CORS.
  - **Database**: PGlite (`@electric-sql/pglite`) + Drizzle ORM (`drizzle-orm/pglite`).
  - **AI**: Google Gemini API (`@google/genai`) strictly on backend with env-configurable `GEMINI_MODEL`.
- **Exact Dependency Pinning**: Pin exact versions in `package.json` (no `^` or `~`). Avoid unnecessary dependencies.

## 2. Database & PGlite Safety Rules

- **Never Delete or Reset `backend/data/pglite/`**: Preserve existing persistent data across all phases.
- **Single-Process Ownership**: Never bypass `acquireKernelProcessLock()` in `backend/src/database/index.ts`. Do not run `db:check` or Drizzle migrations concurrently while `dev:backend` holds the lock.
- **Graceful Shutdown**: Always close Express and `await closeDatabase()` on `SIGTERM`, `SIGINT`, and `SIGBREAK`.
- **Windows / OneDrive Guard**: Keep `ensureWritableDirectoryTree()` intact so OneDrive `ReadOnly` flags do not break Emscripten `NODEFS`.
- **Safe Backups**: Never copy or `tar` a live active PGlite directory while writes occur.

## 3. API, Auth & Security Standards

- **API Prefix**: All backend routes live under `/api/v1/*`.
- **Input Validation**: Validate every request body, params, and query with **Zod**; return consistent `{ error: { code, message, details? } }` JSON payloads via `errorHandler`.
- **Auth & Sessions**: Hash passwords (`crypto.scrypt` with per-user salt), store signed JWT in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies, enforce `users.token_version` revocation, and validate `Origin`/`Referer` on cookie-authenticated mutations.
- **RBAC**: Enforce `Owner/Admin`, `Member`, and `Viewer` permissions server-side on every project-scoped route.
- **Secrets**: Never hardcode API keys, JWT secrets, or encryption keys; never commit `.env` files.

## 4. UI & Frontend Rules

- **Dark-Only `v1.0`**: Follow `docs/DESIGN_SYSTEM.md`, `docs/SCREEN_SPECIFICATIONS.md`, and `docs/RESPONSIVE_DESIGN.md` (`#090B10` canvas, `#11141C` surface, `#6366F1` primary, `#8B5CF6` AI accent).
- **No Fake Completion**: Never hide missing backend endpoints behind fake mock persistence. Keep mock preview indicators explicit until real API data is verified.
- **States**: Every data-driven screen/section must handle Loading (skeletons), Empty, Error (with Retry), and Success states cleanly.

## 5. Verification Gate (Required After Changes)

On Windows PowerShell where `npm.ps1` is restricted, run `npm.cmd`:
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test` (once test runner is wired)
- `npm.cmd run build`
