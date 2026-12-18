# DevFlow — Responsive Design Specification (`v1.0`)

## 1. Unified Multi-Device Philosophy

DevFlow is architected as **one continuous, responsive application** sharing identical routes, data models, and capabilities across Desktop, Tablet, and Mobile—never two separate feature-stripped products. Only container geometry, navigation chrome, and dense data presentation adapt to viewport constraints.

---

## 2. Breakpoint System (Tailwind CSS Aligned)

| Tier | Width Range | Tailwind Prefix | Target Devices |
| :--- | :--- | :--- | :--- |
| **Mobile** | `< 768px` | Default (`< md`) | Phones (`360px`–`430px` portrait, small viewports) |
| **Tablet** | `768px – 1279px` | `md:` (`768px`) / `lg:` (`1024px`) | iPad / Android tablets, split-screen laptops |
| **Desktop** | `>= 1280px` | `xl:` (`1280px`) / `2xl:` (`1536px`) | Standard laptops, external monitors |

> **Zero Horizontal Page Overflow Rule**: `html, body` must never scroll horizontally at `390px`, `834px`, or `1440px` (`AC-UX-01`). Wide artifacts (Kanban columns, tables, code blocks, stack traces) must always be wrapped inside bounded `overflow-x-auto` containers.

---

## 3. Shell & Navigation Behavior Across Viewports

| Shell Element | Desktop (`>= 1280px`) | Tablet (`768px – 1279px`) | Mobile (`< 768px`) |
| :--- | :--- | :--- | :--- |
| **Primary Navigation** | Persistent left sidebar (`240px`), collapsible to `64px` icon rail | Auto-collapsed `64px` icon rail; expands as `240px` overlay on toggle | Hidden by default; accessible via Topbar Hamburger (`Slide-out Drawer`) + **Sticky Bottom Bar** |
| **Project Nav Split** | `Overview`, `Tasks`, `Bugs`, `DevOps Center`, `Team` (all roles), `Settings` (`Owner/Admin` only) | Same (icon rail tooltips + overlay labels) | Same inside slide-out drawer & `More` menu |
| **Project Switcher** | Preserves current module route (`/tasks`, `/bugs`, `/devops`, `/team`, or `/settings` if Admin on target); else navigates to target `Overview` | Same | Same inside slide-out drawer |
| **Bottom Navigation** | None | None | Sticky `60px` + `env(safe-area-inset-bottom)` bar: `Dashboard`, `Tasks`, `Bugs`, `AI`, `More` (opens drawer with `Projects`, `DevOps`, `Team`, `Notifications`, `Settings`, plus `Project Settings` for Admins) |
| **Top Utility Bar** | `56px`: Breadcrumb, `[v1.1]` Cmd+K trigger, `+ Create`, Bell, `Ask AI` | `56px`: Sidebar toggle, Breadcrumb, `[v1.1]` Cmd+K icon, `+ Create`, Bell, `Ask AI` | `52px` + `env(safe-area-inset-top)`: Hamburger, Title (`truncate min-w-0 flex-1`), `+` icon, Bell icon, `Ask AI` icon |
| **Overlay Mutual Exclusion** | Sidebars and drawers coexist cleanly | Opening overlay sidebar **automatically closes** open detail/AI drawers (and vice versa) so they never overlap | Only one full-screen sheet or slide-out drawer active at a time |
| **Detail & AI Drawers** | Right slide-over (`440px` AI / `560px` Task & Bug) | Right overlay drawer (`480px`) with dimmed backdrop | Full-screen (`100vw x 100dvh`) sheet with sticky top Back `<-` bar |
| **Modals** | Centered dialog (`480px` / `640px`) | Centered dialog (`90vw` max `600px`) | Full-width bottom/full-screen sheet (`100vw`) with sticky footer CTA |

### 3.1 Mobile Bottom Bar Project Resolution (`Tasks` & `Bugs`)
When a user on `< 768px` taps **`Tasks`** or **`Bugs`** in the sticky bottom bar while on a non-project route (`/dashboard`, `/projects`, `/ai`, `/notifications`, `/settings`):
1. Resolve to the **last active project** (`lastActiveProjectId` stored in client state).
2. If no last active project exists, fall back to the **first accessible project** returned by `/api/v1/projects`.
3. If the user has **zero projects**, redirect to `/projects` displaying a helpful empty state (*"Create or join a project to manage Tasks and Bugs"*).

> **Search Placement (`v1.0` vs. `v1.1`)**: In `v1.0`, search and filtering live inside individual module toolbars (`Projects`, `Tasks`, `Bugs`, `DevOps`). No ambiguous global search input is placed in the Topbar, preserving clean mobile topbar spacing (`44x44px` touch targets down to `360px`). Global Command Palette (`Cmd/Ctrl + K`) arrives in `v1.1`.

---

## 4. Layout Behavior by Viewport

### 4.1 Desktop (`>= 1280px`)
- **Dashboard**: 4-column KPI grid, full-width DevOps health strip, 60/40 split for `My Work` + `Activity Timeline`.
- **Projects**: 3-column project card grid (`4`-col optional within `1440px` container).
- **AI Assistant (`/ai`)**: Persistent `260px` Conversation History rail + flexible Chat Canvas (`max-w-3xl` readable message column).
- **DevOps Center**: Side-by-side Repo Overview + Deployments cards above full-width tabbed runs/PRs/commits table.

### 4.2 Tablet (`768px – 1279px`)
- **Dashboard**: 2x2 KPI grid, 2-column DevOps strip, `My Work` and `Activity Timeline` stack vertically below `1024px` (`lg:`).
- **Projects**: 2-column card grid.
- **AI Assistant (`/ai`)**: History rail collapses into a toggleable slide-over drawer (`< 1024px`) so the chat canvas retains generous reading width (never overlapping open drawers).
- **DevOps Center**: Repo Overview & Deployments side-by-side (`md:grid-cols-2`); tables keep essential columns and collapse secondary metadata (e.g., Actor/Event) into sub-lines.

### 4.3 Mobile (`< 768px`)
- **Dashboard**: 2x2 compact KPI grid (1-col `< 360px`), stacked DevOps cards, full-width `My Work` above `Activity Timeline`.
- **Projects**: Single-column card stack.
- **AI Assistant (`/ai`)**: Full-viewport chat stream (`100dvh - topbar - bottom nav`), history accessed via header `History` sheet button, prompt starter chips scroll horizontally in a single tidy strip above the composer (`overflow-x-auto`).
- **Settings & Team**: Tabs convert to scrollable horizontal tab strip; Invite Link box wraps URL cleanly with full-width `Copy Link` button.

---

## 5. Responsive Kanban, Tables & DevOps Logs

### 5.1 Supporting All 5 Kanban Statuses Across Every Screen
All five statuses (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) remain first-class on every viewport:
- **Desktop (`>= 1280px`)**: All 5 columns (`296px`, `min-w-[280px] max-w-[320px]`, `12px` gap) displayed horizontally inside a flex `overflow-x-auto` board container. Users can drag-and-drop OR use the card's keyboard-accessible status `<Select>`.
- **Tablet (`768px – 1279px`)**: Horizontal-scroll 5-column board (`296px` columns) with dedicated drag handles (preventing accidental drag while scrolling horizontally) plus prominent `Board | List` toggle in the toolbar.
- **Mobile (`< 768px`)**:
  - Defaults to **Single-Column Status Tabs** (`Backlog (4)` | `To Do (6)` | `In Progress (3)` | `In Review (2)` | `Done (8)`) inside a horizontally scrollable pill bar at the top, showing one clean vertical list of cards for the active status.
  - Mobile Kanban cards retain **up to 2 compact label pills** + `+N` overflow badge (matching desktop parity) and a **one-tap Status `<Select>`** (or Detail Drawer status picker) for moving between any of the 5 statuses.
  - Users can switch to **List View** at any time to see all 5 statuses grouped or filtered together.

### 5.2 Responsive Tables (Task List, Bug Tracker, Team, DevOps)
- **Desktop**: Full multi-column data table (`44px` rows).
- **Tablet**: Hide low-priority columns (e.g., `Created Date`, `Actor`) or fold them under `Title`.
- **Mobile (`< 768px`)**: Convert multi-column tables into **Stacked Compact Cards** (`16px` padding, `12px` gap):
  - Row 1: Monospace Key (`DF-15`) or Workflow Status Icon + Primary Badge (`Critical` / `Failed`).
  - Row 2: Title (`14px` medium).
  - Row 3: Compact metadata line (`Branch`, `Assignee`, `Updated`).

### 5.3 Readable DevOps Pipelines, Stack Traces & AI Code on Mobile (`390px`)
- **Commit SHAs & Branch Names**: Truncate overly long branch names with `truncate max-w-[180px]` + full tooltip/detail view; render short 7-char SHAs in `JetBrains Mono`.
- **CI Failure Logs & Stack Traces**: Render inside `#0D1017` `pre` blocks with `overflow-x-auto`, `text-[12px] leading-5`, max-height scroll (`max-h-[320px]`), and a sticky top-right `Copy` button so raw logs remain readable without stretching the mobile viewport.
- **AI Code Blocks**: Enforce `w-full max-w-full overflow-x-auto` on every `shiki` code container inside Markdown bubbles.

---

## 6. Touch Interaction, Offline Typography & Accessibility Guidelines

1. **Minimum Touch Target (`>= 44x44px`)**: All mobile buttons, bottom-nav items, status tabs, checkboxes (padded hit area), notification rows, and drawer close buttons must have at least `44x44px` hit targets.
2. **Drag-and-Drop Touch Safety**: Configure `@dnd-kit` `PointerSensor` with `distance: 8` on desktop and disable freeform cross-column touch dragging below `768px` in favor of Single-Column Status Tabs + Status `<Select>`.
3. **Virtual Keyboard Safety (Mobile Composer & Forms)**: Use `100dvh` (dynamic viewport height) on full-screen AI and Task/Bug drawers so the mobile soft keyboard never obscures the AI composer or `Save` CTA.
4. **Destructive Action Guardrails**: Never trigger deletes on swipe gestures; require explicit button tap + confirmation modal (typing project key for Project Delete).
5. **PWA Standalone Insets & Local Fonts**: Apply `padding-top: env(safe-area-inset-top)` and `padding-bottom: env(safe-area-inset-bottom)` for notch and home-indicator clearance, and bundle `Inter` and `JetBrains Mono` locally (`@fontsource`) for consistent offline typography.
6. **Reduced Motion & Focus**: Full keyboard focus rings (`2px #6366F1`) on desktop/tablet external keyboards and zero transform animations when `prefers-reduced-motion: reduce` is active.
