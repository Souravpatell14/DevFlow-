# DevFlow — UI/UX Guidelines & Design System

## 1. Design Direction & Philosophy

DevFlow follows a **focused, high-craft dark-only SaaS aesthetic (MVP)** tailored for developers and technical project managers (inspired by modern engineering tools like Linear, Vercel, and Raycast).

### Core Principles
1. **Clarity Over Decoration**: Dense engineering information (boards, bug traces, CI runs) must stay scannable with clear visual hierarchy, subtle 1px hairlines, and restrained color usage.
2. **Dark-First Ergonomics**: Shipped exclusively in dark mode (`#090B10` obsidian canvas) for visual polish and reduced eye strain during coding sessions while maintaining WCAG AA contrast.
3. **Keyboard-First, Touch-Friendly**: Power users get keyboard-accessible status menus and drawer shortcuts (`Cmd/Ctrl + K` command palette in `v1.1`); tablet/mobile users get comfortable touch targets (`>= 44x44px`).
4. **AI Felt, Not Forced**: AI triggers (`Generate Subtasks`, `Analyze with AI`, `Diagnose Failure`) sit naturally inline where decisions happen, accented subtly without flashy gimmicks.

---

## 2. Color System & Semantic Tokens

Use CSS custom properties compatible with **Tailwind CSS + shadcn/ui** theming (see `DESIGN_SYSTEM.md` for the full token matrix):

### Surface & Border Palette (Dark Theme)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090B10` | Primary application canvas |
| `--bg-surface` | `#11141C` | Cards, sidebar, drawers, panels |
| `--bg-elevated` | `#181C26` | Modals, popovers, hovered rows, dropdowns |
| `--bg-subtle` | `#1F2430` | Input backgrounds, code block headers, skeleton loaders |
| `--bg-code` | `#0D1017` | Code blocks, stack traces, CI log excerpts |
| `--border-default` | `#262B38` | 1px card, table, and divider borders |
| `--border-strong` | `#363D4E` | Focused inputs, active card outlines |

### Typography Colors
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--text-primary` | `#F4F5F7` | Headings, card titles, primary body text |
| `--text-secondary` | `#A1A7B5` | Metadata, timestamps, secondary labels |
| `--text-tertiary` | `#8B92A5` | Small readable helper text, captions (`< 14px`, WCAG AA `>= 5.4:1`) |
| `--text-muted` | `#6E7585` | Input placeholders and decorative separators only |

### Brand & Semantic Accents
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--accent-primary` | `#6366F1` (Indigo 500) | Primary CTA buttons, active nav highlight, focus rings |
| `--accent-primary-hover` | `#818CF8` (Indigo 400) | Hover states on primary actions |
| `--accent-ai` | `#8B5CF6` -> `#06B6D4` (subtle Violet/Cyan tint) | AI action buttons, Gemini badges, AI drawer header border |
| `--status-success` | `#10B981` (Emerald 500) | Passed CI, Done tasks, Closed bugs, Active deployment |
| `--status-warning` | `#F59E0B` (Amber 500) | Medium priority/severity, In Progress, Offline banner |
| `--status-danger` | `#EF4444` (Rose/Red 500) | Critical bugs, Open critical defects, Failed CI/Deployment, destructive actions |
| `--status-info` | `#38BDF8` (Sky 400) | Open PRs, Triaged bugs, In Review tasks |

> **Rule**: Never rely on color alone to communicate state—always pair status colors with an icon and/or text label (e.g., `Critical`, `Passed`, `In Review`).

---

## 3. Typography & Spacing Scale

### Font Families & Local Bundling
- **UI & Headings**: `Inter`, system-ui, `-apple-system`, sans-serif
- **Code, Issue Keys (`DF-104`), Commit SHAs, Logs**: `JetBrains Mono`, `Fira Code`, monospace (`tabular-nums` for numbers, timestamps, and counters)
- **Offline PWA Fidelity**: Bundle `Inter` and `JetBrains Mono` locally (e.g., `@fontsource/inter`, `@fontsource/jetbrains-mono`) so installed offline views render exact typography without external font CDNs.

### Type Scale
- **Page Title**: `24px` (`1.5rem`), `font-semibold` (600), `-0.02em` tracking
- **Section Heading**: `18px` (`1.125rem`), `font-semibold` (600)
- **Card / Drawer Title**: `15px–16px`, `font-medium` (500)
- **Body / Task Description**: `14px` (`0.875rem`), `leading-6` (`24px` line height)
- **Compact Metadata / Badges / Table Cells**: `12px` (`0.75rem`), `font-medium`

### Spacing & Radius Grid
- Base unit: **4px** grid (`4, 8, 12, 16, 20, 24, 32, 48px`).
- Card internal padding: `16px` (`p-4`) for compact boards, `20px–24px` (`p-5` / `p-6`) for panels.
- Standardized Border Radius: `6px` (`rounded-md`) for inputs, selects, buttons, and badges; `8px` (`rounded-lg`) for cards and code blocks; `12px` (`rounded-xl`) for dialogs/drawers.

---

## 4. Layout Architecture & Navigation

### Application Shell
1. **Left Navigation Sidebar (Desktop: `240px` expanded / `64px` collapsed)**:
   - **Project Switcher** dropdown at top (preserves active module route when switching projects if accessible, otherwise navigates to new project's `Overview`).
   - Global links: `Dashboard` (`/dashboard`), `Projects` (`/projects`), `AI Assistant` (`/ai`), `Notifications` (`/notifications`), `Settings` (`/settings`).
   - Active Project section (when inside `/projects/:projectId/*`): `Overview`, `Tasks`, `Bugs`, `DevOps Center`, `Team` (all members), `Settings` (`Owner/Admin` only).
   - User profile, Sign Out button, and PWA install status at bottom.
2. **Top Utility Bar (`56px` desktop/tablet, `52px` mobile)**:
   - Breadcrumb (`Project Name / Module`, truncated safely on mobile).
   - In `v1.0`, search/filtering lives inside individual module toolbars (`Projects`, `Tasks`, `Bugs`, `DevOps`); in `v1.1`, the topbar adds the Global Command Palette (`Cmd/Ctrl + K`).
   - Quick **`+ Create`** menu (`New Task`, `Report Bug`, `New Project`).
   - **Notification Bell** with live unread badge (links to popover + `/notifications`).
   - Contextual **`Ask AI`** toggle button.
3. **Main Content Canvas**:
   - Max comfortable reading width (`1440px`) for dashboards/settings; full-bleed horizontal scroll container for desktop Kanban board.
4. **Slide-Over Detail Drawer (`440px–560px` on desktop)**:
   - Used for inspecting Tasks, Bugs, and Contextual AI Assistant without losing board scroll position.

---

## 5. Responsive Behavior

| Breakpoint | Layout Behavior |
| :--- | :--- |
| **Desktop (`>= 1280px`)** | Persistent collapsible left sidebar + topbar + 5-column Kanban (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) + side-by-side detail drawer. |
| **Tablet (`768px – 1279px`)** | Auto-collapsed icon rail sidebar (expandable overlay that never overlaps open drawers) + 2-column dashboard grids + horizontal-scroll Kanban (with drag-handle grip or List view toggle) + `480px` overlay drawer. |
| **Mobile (`< 768px`)** | Sidebar replaced by a **slide-out drawer menu** + **sticky bottom navigation bar** (`Dashboard`, `Tasks`, `Bugs`, `AI`, `More`; `Tasks`/`Bugs` resolve via last active project -> first accessible -> `/projects` empty state). Kanban defaults to **List View or Single-Column Status Tabs** matching all 5 statuses (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`). Detail drawers open full-screen (`100dvh`). Wide tables, stack traces, and code blocks use contained `overflow-x-auto` wrappers to prevent horizontal page overflow. |

---

## 6. Component Standards (`shadcn/ui`)

- **Buttons**: Clear hierarchy (`Primary` Indigo solid, `Secondary` muted surface with 1px border, `Ghost` icon/toolbar actions, `Destructive` red, `AI Action` Violet). Loading states show inline spinner and disable duplicate clicks.
- **Kanban Cards**: Display max 4 scannable elements: Issue Key + Priority Icon, Title (2-line clamp), Label pills (max 2 + `+N`, preserved on mobile), and Footer (Subtask progress + Assignee avatar).
- **Split Markdown Editor (Write / Preview)**: Task descriptions, bug forms (repro steps, expected/actual, image URLs), and comments use a tabbed `Write | Preview` Markdown editor rendered cleanly with `@tailwindcss/typography` and sanitized via `rehype-sanitize`.
- **Badges & Pills**: Low-saturation tinted backgrounds (`bg-emerald-500/10 text-emerald-400 border-emerald-500/20`) instead of harsh neon blocks.
- **AI Code Blocks**: Dark recessed surface (`#0D1017`), syntax highlighted (`shiki`), language label + one-click `Copy` button with `"Copied!"` feedback, contained `overflow-x-auto` horizontal scroll on long lines.
- **Empty States**: Helpful illustration/icon, 1-sentence explanation, and single primary CTA (e.g., `"No bugs reported yet — Report a Bug"`).
- **Loading & Error States**: Skeleton placeholders matching final card geometry (no layout shift); inline error alerts with a `Retry` action.

---

## 7. Motion & Micro-Interactions

- **Subtle & Fast**: Transitions `150ms–200ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Permitted Motion**: Sidebar collapse width, drawer slide-in, dropdown fade/scale, Kanban card lift shadow on drag, streaming AI cursor pulse.
- **Reduced Motion**: Respect `@media (prefers-reduced-motion: reduce)` by disabling slide/transform animations and keeping instant opacity transitions.

---

## 8. Accessibility Checklist (WCAG 2.1 AA)

- Visible `:focus-visible` `2px` Indigo outline on all interactive controls.
- Full keyboard accessibility for Kanban: every card includes a quick status `<Select>` or keyboard move shortcut alongside pointer drag-and-drop.
- Contrast ratio >= `4.5:1` for normal text (using `--text-tertiary` `#8B92A5` minimum for small readable labels) and >= `3:1` for large text and UI borders/icons.
- Proper `aria-label` on icon-only buttons (bell, collapse toggle, copy code, close drawer).
- `aria-live="polite"` regions for toast notifications, AI streaming completion, and offline status banners.

---

## 9. PWA-Specific UI Considerations

- **Standalone Mode Safe Areas**: Respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` for installed mobile PWAs.
- **Manifest Icons & Theme**: Include `192x192`, `512x512`, and `maskable` icons, `display: standalone`, and `theme_color: #090B10`.
- **Install Prompt**: Subtle, dismissible `"Install DevFlow"` banner/button in Sidebar footer when `beforeinstallprompt` fires (never an intrusive popup on first visit).
- **Offline Indicator**: Non-blocking top status strip when `navigator.onLine === false`, clearly marking cached read-only mode.
- **Logout Cache Safety**: Clicking Sign Out purges private Workbox API caches and TanStack Query memory before redirecting to `/login`.

---

## 10. Remaining Open Decisions

1. **Tailwind Version Pin**: Confirm Tailwind CSS `v3` vs `v4` compatibility with the exact `shadcn/ui` CLI release when initializing the repository, and pin exact dependency versions in `package.json`.
