# DevFlow — Visual Design System (`v1.0`)

## 1. Visual Direction & Principles

DevFlow uses a **dark-only (`v1.0`), high-craft developer SaaS aesthetic** centered on precision, density control, and calm focus.

- **Obsidian Depth, Zero Visual Noise**: Layered dark surfaces separated by crisp `1px` hairline borders instead of heavy drop shadows or glowing neon gradients.
- **Restrained Purple/Blue Accents**: Indigo (`#6366F1`) anchors primary navigation and actions; Violet (`#8B5CF6`) subtly distinguishes AI-powered features without breaking system cohesion.
- **Scannable Engineering Hierarchy**: Tabular monospace metadata (`DF-14`, commit SHAs, timestamps) pairs cleanly with `Inter` UI typography.
- **Accessibility First**: All text, interactive states, and semantic badges meet **WCAG 2.1 Level AA** contrast (`>= 4.5:1` normal text, `>= 3:1` large text/UI controls), and color is always paired with icons or text labels.

---

## 2. Color Palette & Design Tokens

### 2.1 Surface & Border Tokens (Dark-Only `v1.0`)
| CSS Token | Hex / Value | Elevation / Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090B10` | Root application background |
| `--bg-surface` | `#11141C` | Primary containers: sidebar, cards, panels, drawers |
| `--bg-elevated` | `#181C26` | Interactive surfaces: modals, dropdowns, popovers, hovered rows |
| `--bg-subtle` | `#1F2430` | Input fields, segmented controls, skeleton placeholders, table headers |
| `--bg-code` | `#0D1017` | Recessed surface for code blocks, stack traces, and CI log excerpts |
| `--border-subtle` | `#1B1F2B` | Row dividers, inner list separators |
| `--border-default` | `#262B38` | Default `1px` borders for cards, sidebar, inputs, and tables |
| `--border-strong` | `#363D4E` | Active borders, hover outlines, focused field borders |

### 2.2 Text Hierarchy Tokens
| CSS Token | Hex | Usage | Contrast on `#11141C` / `#181C26` |
| :--- | :--- | :--- | :---: |
| `--text-primary` | `#F4F5F7` | Headings, primary titles, body text | ~16.8:1 / ~15.4:1 (AAA) |
| `--text-secondary` | `#A1A7B5` | Subtitles, timestamps, table metadata | ~7.4:1 / ~6.8:1 (AAA) |
| `--text-tertiary` | `#8B92A5` | Small readable helper copy, captions, and secondary badges (`< 14px`) | ~5.8:1 / ~5.4:1 (AA Pass) |
| `--text-muted` | `#6E7585` | Input placeholders and decorative dividers only | ~3.9:1 (Non-essential UI only) |
| `--text-disabled` | `#4B5263` | Inactive/disabled controls only | — |

> **Accessibility Guardrail**: Never use `--text-muted` (`#6E7585`) for essential helper text, error hints, or metadata `< 14px`; always use `--text-tertiary` (`#8B92A5`, `>= 5.4:1`) or `--text-secondary` (`#A1A7B5`).

### 2.3 Brand & AI Accent Tokens
| CSS Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--accent-primary` | `#6366F1` (Indigo 500) | Primary CTA buttons, active sidebar indicator, `:focus-visible` ring |
| `--accent-primary-hover` | `#818CF8` (Indigo 400) | Primary button hover, active link text |
| `--accent-primary-pressed` | `#4F46E5` (Indigo 600) | Pressed primary button state |
| `--accent-primary-soft` | `rgba(99, 102, 241, 0.14)` | Active navigation pill background, selected filter chip |
| `--accent-ai` | `#8B5CF6` (Violet 500) | AI action triggers, Gemini icon accent, AI drawer top accent line |
| `--accent-ai-soft` | `rgba(139, 92, 246, 0.14)` | AI badge/button tinted background (`border: rgba(139, 92, 246, 0.30)`) |
| `--accent-ai-stream` | `#06B6D4` (Cyan 500) | Subtle live SSE streaming cursor/pulse dot in AI Assistant |

> **Anti-Clutter Rule**: Avoid large multi-color gradient backgrounds on cards or headers. Restrict AI Violet/Cyan accents to small `1px` borders, `16px` icon tints, and compact action pills.

### 2.4 Semantic, Task, Bug & Priority Status Tokens
Every status token defines a **Foreground**, **Soft Fill (`10%–14%`)**, and **Border (`20%–30%`)**:

| Category | State | Foreground | Soft Fill / Border | Paired Icon (`lucide-react`) |
| :--- | :--- | :--- | :--- | :--- |
| **System / CI** | Success / `Active` (Deploy) | `#10B981` | `rgba(16,185,129,0.12)` / `0.25` | `CheckCircle2` |
| **System / CI** | Warning / `Running` / Offline | `#F59E0B` | `rgba(245,158,11,0.12)` / `0.25` | `Clock` / `AlertTriangle` |
| **System / CI** | Danger / `Failed` | `#EF4444` | `rgba(239,68,68,0.12)` / `0.25` | `XCircle` |
| **System / CI** | Info / Open PR | `#38BDF8` | `rgba(56,189,248,0.12)` / `0.25` | `GitPullRequest` |
| **Task Status** | `Backlog` | `#94A3B8` | `rgba(148,163,184,0.10)` / `0.20` | `CircleDashed` |
| **Task Status** | `To Do` | `#CBD5E1` | `rgba(203,213,225,0.10)` / `0.20` | `Circle` |
| **Task Status** | `In Progress` | `#F59E0B` | `rgba(245,158,11,0.12)` / `0.25` | `Clock` |
| **Task Status** | `In Review` | `#38BDF8` | `rgba(56,189,248,0.12)` / `0.25` | `Eye` |
| **Task Status** | `Done` | `#10B981` | `rgba(16,185,129,0.12)` / `0.25` | `CheckCircle2` |
| **Task Priority** | `Urgent` | `#EF4444` | `rgba(239,68,68,0.12)` / `0.25` | `AlertOctagon` |
| **Task Priority** | `High` | `#F97316` | `rgba(249,115,22,0.12)` / `0.25` | `ArrowUp` |
| **Task Priority** | `Medium` | `#F59E0B` | `rgba(245,158,11,0.12)` / `0.25` | `Minus` |
| **Task Priority** | `Low` | `#8B92A5` | `rgba(139,146,165,0.10)` / `0.20` | `ArrowDown` |
| **Bug Severity** | `Critical` | `#EF4444` | `rgba(239,68,68,0.14)` / `0.30` | `Flame` |
| **Bug Severity** | `High` | `#F97316` | `rgba(249,115,22,0.12)` / `0.25` | `AlertTriangle` |
| **Bug Severity** | `Medium` | `#F59E0B` | `rgba(245,158,11,0.12)` / `0.25` | `AlertCircle` |
| **Bug Severity** | `Low` | `#8B92A5` | `rgba(139,146,165,0.10)` / `0.20` | `Info` |
| **Bug Status** | `Open` | `#EF4444` | `rgba(239,68,68,0.12)` / `0.25` | `Bug` |
| **Bug Status** | `Triaged` | `#38BDF8` | `rgba(56,189,248,0.12)` / `0.25` | `Tag` |
| **Bug Status** | `In Progress` | `#F59E0B` | `rgba(245,158,11,0.12)` / `0.25` | `Clock` |
| **Bug Status** | `Resolved` | `#818CF8` | `rgba(129,140,248,0.12)` / `0.25` | `CheckCircle` |
| **Bug Status** | `Closed` | `#10B981` | `rgba(16,185,129,0.12)` / `0.25` | `CheckCircle2` |

### 2.5 `shadcn/ui` CSS Variable Mapping
Map semantic tokens directly into Tailwind CSS / `shadcn/ui` root variables under dark mode:
- `--background`: `#090B10` | `--foreground`: `#F4F5F7`
- `--card`: `#11141C` | `--card-foreground`: `#F4F5F7`
- `--popover`: `#181C26` | `--popover-foreground`: `#F4F5F7`
- `--primary`: `#6366F1` | `--primary-foreground`: `#FFFFFF`
- `--secondary`: `#1F2430` | `--secondary-foreground`: `#F4F5F7`
- `--muted`: `#181C26` | `--muted-foreground`: `#A1A7B5`
- `--accent`: `#1F2430` | `--accent-foreground`: `#F4F5F7`
- `--destructive`: `#EF4444` | `--destructive-foreground`: `#FFFFFF`
- `--border`: `#262B38` | `--input`: `#262B38` | `--ring`: `#6366F1`

---

## 3. Typography System

### 3.1 Font Stack & Offline PWA Bundling
- **Primary UI & Headings**: `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Monospace (Code, Issue Keys, SHAs, Logs)**: `'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace`
- **Local Font Bundling**: Bundle `Inter` and `JetBrains Mono` locally in the Vite frontend assets (e.g., via `@fontsource/inter` and `@fontsource/jetbrains-mono`) so the PWA renders consistent typography offline without relying on external font CDNs.
- **Numeric Discipline**: Apply `font-variant-numeric: tabular-nums` on KPI counters, dates, commit hashes, durations, and column badge counts.

### 3.2 Type Scale
| Role | Size / Line Height | Weight | Tracking | Example Usage |
| :--- | :--- | :---: | :---: | :--- |
| **Page Title (`H1`)** | `24px / 32px` | `600` | `-0.02em` | `Dashboard`, `DevOps Center` |
| **Section Heading (`H2`)** | `18px / 26px` | `600` | `-0.015em` | `My Work`, `Workflow Runs` |
| **Card / Drawer Title (`H3`)** | `15px / 22px` | `500` | `-0.01em` | `DF-14 Implement JWT Auth` |
| **Body / Markdown Prose** | `14px / 24px` | `400` | `0` | Task descriptions, bug repro steps, AI chat prose |
| **UI Control / Nav Item** | `13px / 20px` | `500` | `0` | Sidebar items, buttons, form labels |
| **Compact Metadata / Badge** | `12px / 16px` | `500` | `+0.01em` | Status pills, table cells, timestamps |
| **Micro Section Label** | `11px / 16px` | `600` | `+0.06em` | Uppercase sidebar group headers (`PROJECT`) |

### 3.3 Markdown & Code Rendering Rules
- Render user and AI Markdown using `@tailwindcss/typography` (`prose prose-invert prose-sm max-w-none`) sanitized via `rehype-sanitize`.
- Inline code uses `--bg-subtle` (`#1F2430`) with `1px` `--border-default` and `4px` radius (`JetBrains Mono`, `12.5px`).
- Multi-line code blocks use `--bg-code` (`#0D1017`), `shiki` dark syntax highlighting, top bar showing language + `Copy` button, and internal `overflow-x-auto`.

---

## 4. Spacing & Sizing Scale

### 4.1 Spacing Grid (`4px` Base)
`4px` (`1`), `8px` (`2`), `12px` (`3`), `16px` (`4`), `20px` (`5`), `24px` (`6`), `32px` (`8`), `40px` (`10`), `48px` (`12`), `64px` (`16`).

### 4.2 Layout & Component Dimensions
| Element | Standard Size | Notes |
| :--- | :--- | :--- |
| **Desktop Sidebar** | `240px` expanded / `64px` collapsed | Smooth width transition |
| **Top Utility Bar** | `56px` desktop/tablet / `52px` mobile | Sticky across scroll |
| **Mobile Bottom Nav** | `60px` + `env(safe-area-inset-bottom)` | Sticky on `< 768px` |
| **Content Max Width** | `1440px` centered | Full-bleed allowed for desktop Kanban |
| **Kanban Column Width** | `296px` (`min-w-[280px] max-w-[320px]`) | `12px` gap between columns |
| **Detail Slide-Over Drawer** | `560px` (Task/Bug) / `440px` (AI drawer) | `480px` on tablet; `100vw` full-screen on `< 768px` |
| **Modal Widths** | `480px` (Milestone/Confirm/Invite), `640px` (Project/Task/Bug Create) | Centered on desktop/tablet |
| **Control Heights** | `36px` (default input/button), `32px` (compact desktop toolbar), `44px` (mobile touch target) | Enforce `>= 44x44px` hit target on touch devices |
| **Card Padding** | `16px` (Kanban/compact cards), `20px–24px` (Dashboard/Settings panels) | `12px` internal stack gaps |

---

## 5. Border, Radius & Shadow Rules

- **Hairline Borders Over Shadows**: Every card, panel, sidebar, and drawer uses `1px solid var(--border-default)` (`#262B38`).
- **Standardized Border Radius Scale**:
  - `4px` (`rounded-sm`): Checkboxes, inline code chips, `<kbd>` hints.
  - `6px` (`rounded-md`): **All form inputs, selects, buttons**, dropdown items, status badges, nav items.
  - `8px` (`rounded-lg`): Kanban cards, KPI cards, code blocks, alert banners.
  - `12px` (`rounded-xl`): Modals, drawers, auth card, command containers.
  - `9999px` (`rounded-full`): Avatars, unread indicator dots, pill toggles.
- **Elevation & Shadow Scale**:
  - **Level 0 (Canvas)**: `#090B10`, no shadow.
  - **Level 1 (Cards / Sidebar)**: `#11141C`, `1px` border, no shadow.
  - **Level 2 (Popovers / Dropdowns / Dragging Card)**: `#181C26`, `1px` `--border-strong`, `0 8px 24px -4px rgba(0, 0, 0, 0.55)`.
  - **Level 3 (Modals / Drawers)**: `#181C26` / `#11141C`, `1px` `--border-strong`, `0 20px 48px -12px rgba(0, 0, 0, 0.75)` over `rgba(9, 11, 16, 0.70)` backdrop (`backdrop-blur-[2px]`).

---

## 6. Iconography

- **Library**: `lucide-react` exclusively for consistent stroke geometry (`strokeWidth={1.75}`).
- **Sizing**:
  - `14px`: Inside badges, priority indicators, inline metadata.
  - `16px`: Buttons, sidebar links, topbar actions, input prefixes.
  - `20px`: Page header icons, empty-state/alert accents.
  - `28px–36px`: Empty state illustrations (paired with soft circular `--bg-subtle` backing).
- **AI Iconography**: Use `Sparkles` (`16px`) tinted `--accent-ai` (`#8B5CF6`) consistently across all Gemini-powered entry points (`Ask AI`, `Generate Subtasks`, `Analyze with AI`, `Diagnose Failure`).

---

## 7. Component Styling Principles (`shadcn/ui`)

### 7.1 Buttons
- **Primary**: Solid `#6366F1` background, white text, hover `#818CF8`, `6px` radius, `36px` height.
- **Secondary**: `#181C26` background, `1px` `#262B38` border, hover `#1F2430` + `#363D4E` border, `6px` radius.
- **AI Action Button**: `rgba(139, 92, 246, 0.14)` fill, `1px` `rgba(139, 92, 246, 0.30)` border, `#C4B5FD` text + `Sparkles` icon, `6px` radius. Stands out clearly from standard CRUD buttons without loud gradients.
- **Ghost**: Transparent until hover (`#1F2430`), used for icon buttons and table row actions.
- **Destructive**: `rgba(239, 68, 68, 0.14)` fill + `#FCA5A5` text (or solid `#EF4444` inside confirmation modal).
- **Disabled / Restricted State**: `opacity-50 cursor-not-allowed` paired with accessible tooltip explaining why (e.g., offline or `Viewer` role).
- **Loading State**: Replace or prefix icon with spinning `Loader2` and set `disabled` + `aria-busy="true"`.

### 7.2 Form Controls & Split Markdown Editor
- Inputs (`#0D1017` or `#181C26`) with `1px` `#262B38` border and **`6px` (`rounded-md`)** radius; focus applies `2px` `#6366F1` ring (`focus-visible:ring-2 focus-visible:ring-indigo-500/70`).
- **Split Markdown Editor (`Write | Preview`)**: Compact header tabs (`Write`, `Preview`) + `--text-tertiary` helper footer (`Supports **bold**, `code`, and image URLs`).

### 7.3 Cards, Tables & Kanban Cards
- **Kanban Card** (max 4 scannable rows):
  1. Top row: Monospace issue key (`DF-14`) + Priority icon.
  2. Title: `14px` medium, clamped to 2 lines (`line-clamp-2`).
  3. Labels: Up to 2 compact tags + `+N` overflow badge (kept consistent across desktop and mobile).
  4. Footer: Subtask fraction (`3/5`) or linked PR icon + Assignee avatar (`22px`).
- **Tables**: Sticky `#181C26` header (`12px` medium `--text-secondary`), `44px–48px` row height, `1px` `--border-subtle` dividers, subtle `#181C26` row hover.

### 7.4 Feedback, Loading & Motion States
- **Skeletons**: Pulse `#1F2430` -> `#262B38` matching exact layout geometry (preventing layout shift).
- **Empty States**: Centered compact block inside `--bg-surface`, `32px` muted icon, 1-line title, 1-line guidance (`--text-tertiary`), single primary CTA.
- **Toasts**: Bottom-right on desktop, top-center above safe area on mobile; `aria-live="polite"`.
- **Transitions**: `150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)` for drawers, popovers, sidebar collapse, and hover borders. Honor `@media (prefers-reduced-motion: reduce)` by disabling transforms/slides.
