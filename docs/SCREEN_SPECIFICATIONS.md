# DevFlow — Screen Specifications (`v1.0`)

Every screen below shares one unified application shell (except Auth and Error Fallbacks) and maps directly to the approved requirements in `PRD.md`, `MVP_SCOPE.md`, `USER_FLOWS.md`, `DESIGN_SYSTEM.md`, and `ACCEPTANCE_CRITERIA.md`.

---

## Global Application Shell (Authenticated Screens)

- **Left Sidebar (`240px` / `64px` collapsed on Desktop; slide-out drawer on Mobile)**:
  - **Top**: DevFlow brand mark + **Project Switcher** dropdown (with quick filter). Switching from `/projects/A/<module>` to Project B preserves `<module>` (`/tasks`, `/bugs`, `/devops`, `/team`, or `/settings` if the user is Owner/Admin on Project B); otherwise navigates to `/projects/B/overview`.
  - **Global Nav**: `Dashboard` (`/dashboard`), `Projects` (`/projects`), `AI Assistant` (`/ai`), `Notifications` (`/notifications`), `Settings` (`/settings`).
  - **Project Nav** (shown when inside `/projects/:projectId/*`):
    - `Overview` (`/projects/:projectId/overview`)
    - `Tasks` (`/projects/:projectId/tasks`)
    - `Bugs` (`/projects/:projectId/bugs`)
    - `DevOps Center` (`/projects/:projectId/devops`)
    - `Team` (`/projects/:projectId/team` — visible to `Owner`, `Admin`, `Member`, `Viewer`)
    - `Settings` (`/projects/:projectId/settings` — visible **only** to `Owner` and `Admin`)
  - **Footer**: Subtle dismissible `"Install App"` PWA button (when `beforeinstallprompt` fires), Connection/Offline dot, User Avatar + Name + `Sign Out` action.
- **Top Utility Bar (`56px` desktop/tablet, `52px` mobile)**:
  - Left: Mobile menu button (`< 768px`) + Breadcrumb (`Project Key / Section`, `truncate min-w-0 flex-1` on mobile).
  - Right:
    - `[v1.1]` Global Command Palette trigger (`Cmd/Ctrl + K`). *(In `v1.0`, search and filtering live directly inside individual module toolbars; no ambiguous global search input is shown in the Topbar.)*
    - **`+ Create`** dropdown (`New Task`, `Report Bug`, `New Project`).
    - **Notification Bell** with live SSE unread badge (opens popover + link to `/notifications`).
    - **`Ask AI`** button (opens contextual AI slide-over drawer).
- **Offline Strip**: Non-blocking amber banner directly below topbar when `navigator.onLine === false`: *"Offline Mode — viewing cached data. Editing and AI features require connection."*

---

## Role-Based UI Visibility Matrix

| Action / UI Control | `Owner / Admin` | `Member` | `Viewer` |
| :--- | :---: | :---: | :---: |
| Project Settings nav & `/projects/:id/settings` | Visible | Hidden (`403` direct URL) | Hidden (`403` direct URL) |
| Team Roster (`/projects/:id/team`) | Full manage | Read-only | Read-only |
| Create / Edit / Move Tasks, Bugs, Milestones | Visible | Visible | Hidden / Read-only |
| Delete Tasks & Bugs | Any item | Own items only | Hidden |
| Comments & `@mentions` | Enabled | Enabled | Enabled |
| **AI Assistant & AI Actions** (`Generate Subtasks`, `Analyze with AI`, `Diagnose Failure`, AI Composer) | Enabled | Enabled | **Read-only history**: Viewers can read existing `ai_conversations`; composer & all AI trigger buttons are hidden or disabled with tooltip `"Viewers have read-only access to AI history"` |
| Global `+ Create` -> `New Task` / `Report Bug` | Project listed | Project listed | Project excluded from writable list |

---

## Shared Modal Specifications (`v1.0`)

### Modal A: Create Task Modal (`640px` desktop / full-screen mobile)
- **Trigger**: Topbar `+ Create -> New Task`, Dashboard `+ New Task`, or Tasks Toolbar `+ Add Task`.
- **Fields**:
  - **Project Selector** *(shown when opened outside `/projects/:projectId/*`)*: Lists **only projects where the user has `Owner`, `Admin`, or `Member` write permission**. If zero writable projects exist, displays an inline notice (*"You need write access to a project before creating a task"*) with a `Go to Projects` link and disables submission.
  - **Title** (required, `6px` input radius), **Description** (split `Write | Preview` Markdown editor), **Status** (defaults to `To Do`; supports all 5: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`), **Priority** (`Urgent`, `High`, `Medium`, `Low`), **Assignee**, **Milestone**, **Labels**, **Due Date**.
- **States**: *Loading* (`Loader2` on `Create Task` CTA), *Error* (inline Zod field errors or network alert keeping input intact), *Success* (closes modal, shows toast `"Created DF-16"`, updates board/list/My Work).

### Modal B: Report Bug Modal (`640px` desktop / full-screen mobile)
- **Trigger**: Topbar `+ Create -> Report Bug`, Dashboard `+ Report Bug`, or Bugs Toolbar `+ Report Bug`.
- **Fields**:
  - **Project Selector** *(when opened outside project context)*: Lists **only writable projects** (`Owner/Admin/Member`); disables submit with helpful notice if zero writable projects exist.
  - **Title** (required), **Severity** (`Critical`, `High`, `Medium`, `Low`), **Status** (defaults to `Open`), **Environment / Commit SHA**, **Steps to Reproduce**, **Expected Behavior**, **Actual Behavior** (Markdown `Write | Preview` + optional image URLs; `[v1.1]` binary screenshot dropzone), **Stack Trace** (`JetBrains Mono`), **Assignee**, **Milestone**.
- **States**: *Loading* (`Loader2` submit), *Error* (inline field validation), *Success* (toast `"Reported DF-17"`, updates Bug Tracker & triggers assignee SSE notification).

### Modal C: Create / Edit Milestone Modal (`480px`)
- **Trigger**: Project Overview `+ Add Milestone` or Milestone edit action (`Owner/Admin/Member`).
- **Fields**: **Title** (required), **Description**, **Target Date**, **Status** (`Active`, `Completed`).
- **States**: *Loading* (save button spinner), *Error* (inline validation), *Success* (updates Milestones list and completion progress bar).

---

## Screen 1: Sign In / Registration (`/login`, `/register`, `/invite/:token`)

- **Layout Structure**: Centered single-column auth canvas (`#090B10`), subtle top brand header, `440px` max-width card (`#11141C`, `1px` `#262B38`, `12px` radius).
- **Components**:
  - Brand logo + short tagline (`"Plan, debug, and ship from one workspace"`).
  - Context banner when arriving via `/invite/:token` (e.g., *"You've been invited to join **CampusCart** as **Member**"*).
  - Form fields (`6px` input radius):
    - Sign In: `Email`, `Password` (with show/hide toggle), `Sign In` primary button.
    - Register (`ALLOW_PUBLIC_SIGNUP=true` or valid invite): `Full Name`, `Username (@handle)`, `Email`, `Password` (live strength hint), `Create Account` button.
  - Mode switch link (`Don't have an account? Sign up` / `Already have an account? Sign in`).
  - `[v1.1]` Placeholder region noted for future `Continue with GitHub` OAuth button.
- **Navigation**: Successful auth redirects to `/dashboard` (or `/projects/:id/overview` if accepting an invite).
- **User Interactions**: Client + server Zod validation; password visibility toggle; `Enter` submits form.
- **Responsive Behavior**: Full-width card with `16px` horizontal padding on mobile (`360px–390px`); centered on tablet/desktop.
- **UI States**:
  - *Loading*: Button shows `Loader2` spinner and disables inputs.
  - *Success*: Sets `httpOnly` cookie and redirects cleanly.
  - *Error*: `401` generic banner (`"Invalid email or password"`), `409` inline duplicate email/`@username` error, `403` when `ALLOW_PUBLIC_SIGNUP=false` without an invite, or expired/used invite recovery screen with `"Back to Sign In"`.

---

## Screen 2: Dashboard (`/dashboard`)

- **Layout Structure**: `1440px` max-width container (`24px` padding desktop, `16px` mobile):
  1. **Header Row**: Greeting (`"Welcome back, Alex"`), Quick Actions (`+ New Task`, `+ Report Bug`, `Ask AI`, `+ New Project`; task/bug/AI actions respect writable project & Viewer rules).
  2. **KPI Strip (4-column grid desktop -> 2x2 tablet -> 2x2 / 1-col `< 360px` mobile)**: `Active Projects`, `Assigned to Me`, `Open Critical/High Bugs`, `CI/CD Health`.
  3. **DevOps Health Strip**: Compact horizontal cards per linked project showing branch CI status badge (`Passed`/`Failed`/`Running`) + `Production` deployment SHA & status.
  4. **Main 2-Column Split (60% / 40% on desktop; stacked on `< 1024px`)**:
     - Left: **My Work Queue** (tabs: `All | Tasks | Bugs`, sort by Priority / Due Date).
     - Right: **Recent Activity Timeline** (live SSE stream scoped to user's projects).
- **Components**: KPI Stat Cards, Priority/Severity Pills, Inline Status `<Select>` on My Work rows (disabled for `Viewer`), Activity Event rows with deep links.
- **User Interactions**: One-click status update from My Work; clicking any row opens Task/Bug Detail Drawer or navigates to DevOps Run; Quick Action buttons open Modals A/B or Project Modal without leaving Dashboard.
- **Responsive Behavior**: 4-col KPI -> 2-col -> stacked; My Work rows compress secondary columns below `768px`.
- **UI States**:
  - *Loading*: 4 KPI skeletons + 5 list row skeletons.
  - *Empty (New User)*: Onboarding checklist card (`1. Create a Project`, `2. Link GitHub Repo`, `3. Generate Tasks with AI`).
  - *Success*: Optimistic status update toast on My Work change.
  - *Error*: Inline retry banner per failed query panel.

---

## Screen 3: Projects (`/projects`)

- **Layout Structure**: Header (`Projects` + module search input & status filter `Active | On Hold | Archived` + `+ New Project` button) above a responsive **3-column Project Card Grid** (`3` desktop, `2` tablet, `1` mobile).
- **Components**:
  - **Project Card**: Key badge (`DF`), Project Name, Status pill, 2-line description, Tech Stack chips (max 3 + `+N`), Footer metrics (Task completion bar, Open bugs count, Member avatars, Linked GitHub repo indicator).
  - **Create / Edit Project Modal (`640px`)**: `Name`, `Project Key` (auto-suggested, editable uppercase 2–6 chars), `Description`, `Tech Stack` tag input, `Status`.
- **Navigation**: Clicking a card opens `/projects/:projectId/overview` (and updates `lastActiveProjectId`).
- **User Interactions**: Filter by status (`Active`, `On Hold`, `Archived`), search by name/key inside module toolbar, create new project (`Owner/Admin` role assigned automatically).
- **UI States**:
  - *Loading*: 6 Project Card skeletons matching grid geometry.
  - *Empty*: `"No projects yet"` card with `Create Your First Project` CTA (or `"No matching projects"` with `Reset Filters`).
  - *Success*: Toast `"Project DevFlow (DF) created"` + redirect to Project Overview.
  - *Error*: Duplicate Project Key (`409`) inline error inside modal; retry banner if grid fetch fails.

---

## Screen 4: Project Overview (`/projects/:projectId/overview`)

- **Layout Structure**: Project Header (Name, `DF` badge, Status badge, Tech Stack tags, Linked Repo badge -> DevOps shortcut) + 2-column body:
  - **Left (65%)**: Summary Metrics Row (`Completion %`, `Open Tasks`, `Open Bugs`, `Latest Deploy`), **Milestones Section** (list of milestones with target date, progress bar, `+ Add Milestone` via Modal C for `Admin`/`Member`; hidden for `Viewer`), and **Recent Project Activity**.
  - **Right (35%)**: **Team Roster Card** (members + role badges + `View Team` link to `/team`) & **GitHub Sync Summary Card** (last commit + latest workflow run).
- **User Interactions**: Create/edit/complete Milestones; click metrics to deep-link into filtered Tasks/Bugs/DevOps views.
- **Responsive Behavior**: 2-column collapses to single column (`Metrics -> Milestones -> Repo Summary -> Team Roster -> Activity`) on `< 1024px`.
- **UI States**:
  - *Loading*: Metric card skeletons + milestone & activity skeletons.
  - *Empty*: Empty milestone card (`"No milestones yet"` + `+ Add Milestone` for writable roles).
  - *Success*: Milestone created/updated toast + live % completion recalculation.
  - *Error*: Inline section retry alert on fetch/mutation failure.

---

## Screen 5: Kanban Board & Task List (`/projects/:projectId/tasks`)

- **Layout Structure**:
  1. **Toolbar**: View Switcher (`Board` | `List`), Module Search input, Filter Popover (`Assignee`, `Priority`, `Milestone`, `Label`), `+ Add Task` primary button (hidden for `Viewer`).
  2. **Board View (Desktop/Tablet)**: 5 columns (`296px`, `min-w-[280px] max-w-[320px]`): **`Backlog`**, **`To Do`**, **`In Progress`**, **`In Review`**, **`Done`** with item count pills and column `+` quick-add footer.
  3. **List View**: Dense sortable table (`Issue Key`, `Title`, `Status`, `Priority`, `Assignee`, `Due Date`, `Subtasks`).
- **Components**: `@dnd-kit` draggable Task Cards (up to 2 compact label pills + `+N`, drag handle + accessible Status `<Select>`), Filter Chips bar with `Clear All`.
- **User Interactions**: Drag-and-drop or keyboard/tap status `<Select>` persists via `PATCH /api/v1/tasks/:id` optimistically; clicking card opens **Task Details Drawer**; switching Board/List preserves active filters.
- **Responsive Behavior**:
  - Desktop (`>= 1280px`): All 5 columns side-by-side inside `overflow-x-auto`.
  - Tablet (`768px–1279px`): Horizontal scroll with explicit drag-handle grip + `List` toggle.
  - Mobile (`< 768px`): Defaults to **Single-Column Status Tabs** (`Backlog | To Do | In Progress | In Review | Done`) or **List View**; mobile Kanban cards retain up to 2 compact label pills + `+N` and one-tap Status `<Select>`.
- **UI States**:
  - *Loading*: 5 column skeletons with 3 card skeletons each.
  - *Empty*: `"No tasks match your filters"` (`Reset Filters`) or `"No tasks in this project"` (`+ Add Task`).
  - *Success*: Optimistic column update + subtle toast on task creation/deletion.
  - *Error*: Optimistic move rollback + error toast if `PATCH` fails; `Viewer` sees read-only board/list without drag handles or edit buttons.

---

## Screen 6: Task Details (Slide-Over Drawer / `/projects/:projectId/tasks/:taskId`)

- **Layout Structure**: `560px` right slide-over drawer (`480px` tablet; `100vw` full-screen mobile) with sticky header (`DF-14`, Status `<Select>`, `Ask AI` button, Delete/More menu, Close `X`).
- **Components**:
  - **Editable Title** + **Split `Write | Preview` Markdown Description** (read-only for `Viewer`).
  - **Metadata Grid (2-col)**: `Status`, `Priority`, `Assignee`, `Milestone`, `Due Date`, `Labels`.
  - **Subtasks Section**: Progress bar (`2/5 completed`), inline checklist checkboxes, inline `+ Add Subtask`, and Violet **`Generate Subtasks with AI`** button (hidden/disabled for `Viewer` with read-only explanation; opens reviewable AI proposal checklist before saving).
  - **Auto-Linked GitHub Activity**: List of commits & PRs referencing `DF-14` (`issue_github_links`) with branch/SHA and external GitHub link.
  - **Comments & Activity**: Threaded Markdown comments with `@username` autocomplete + chronological status change log.
- **User Interactions**: Edit fields; toggle subtask checkboxes; comment submission triggers SSE notification for `@mentioned` teammates.
- **UI States**:
  - *Loading*: Drawer header + metadata + checklist skeletons when deep-linked directly to `/tasks/:taskId`.
  - *Empty*: Helpful subtle states for `0 subtasks`, `0 linked commits/PRs`, and `0 comments`.
  - *Success*: `"Task updated"` / `"Subtasks saved"` / `"Comment posted"` feedback.
  - *Error / Offline / Viewer*: Offline disables mutating/AI controls; AI breakdown error displays retry action; `Viewer` can comment & read, while edit/delete/AI breakdown controls are disabled/hidden.

---

## Screen 7: Bug Tracker (`/projects/:projectId/bugs` + Bug Detail Drawer)

- **Layout Structure**:
  1. **Toolbar**: Severity Quick-Filter pills (`All`, `Critical`, `High`, `Medium`, `Low`), Status filter (`Open`, `Triaged`, `In Progress`, `Resolved`, `Closed`), Module Search input, **`+ Report Bug`** button (hidden for `Viewer`).
  2. **Bug Table / List**: Columns: `Key (DF-15)`, `Severity Badge`, `Title`, `Status Badge`, `Environment`, `Assignee`, `Updated`.
  3. **Bug Detail Drawer (`560px`)**: Structured sections (`Status` lifecycle selector, `Severity`, `Steps to Reproduce`, `Expected Behavior`, `Actual Behavior`, `Environment / Commit SHA`, `Stack Trace` in `#0D1017` monospace block with Copy & `overflow-x-auto`, Markdown image URL previews in `v1.0` [`[v1.1]` binary upload dropzone], `Resolution Notes`, `[v1.1]` Linked Task slot, Comments & Audit Trail).
- **AI Integration**: Violet **`Analyze with AI`** button inside Bug Detail Drawer -> renders structured diagnosis (*Probable Root Cause*, *Suspected Files/Layers*, *Suggested Fix*) + **`Continue in AI Assistant`** button (`Viewer` sees any past diagnosis/AI threads read-only; AI trigger buttons disabled/hidden with read-only explanation).
- **Responsive Behavior**: On `< 768px`, Bug table renders as stacked mobile Bug Cards; Stack Trace block stays inside `overflow-x-auto` wrapper.
- **UI States**:
  - *Loading*: Table row / stacked card skeletons + drawer skeleton on deep link.
  - *Empty*: `"Zero bugs reported"` with `+ Report Bug` CTA (or `"No bugs match filters"`).
  - *Success*: Toast on bug creation, status lifecycle transition (`Open` -> `Resolved` -> `Closed`), or AI diagnosis completion.
  - *Error*: Preserves form input; displays retryable AI/network error alert.

---

## Screen 8: AI Assistant (`/ai` Workspace + Contextual Slide-Over Drawer)

- **Visual Distinction**: Shares `#090B10` / `#11141C` surfaces and typography, distinguished by a subtle `#8B5CF6` top accent hairline, `Sparkles` icon badges, and `#0D1017` `shiki` code blocks with one-click `Copy`.
- **Layout Structure (`/ai` Full Page)**:
  - **Left History Rail (`260px`, collapsible drawer `< 1024px`)**: `+ New Chat` button (disabled for `Viewer`), Project filter, Saved `ai_conversations` list grouped by Today / Previous 7 Days / Context, each with a `...` menu for **Rename** and **Delete** (with confirmation; hidden for `Viewer`).
  - **Main Chat Canvas**:
    - **Context Bar**: Active Project selector + expandable **Context Preview Chip** (shows attached Task `DF-14`, Bug `DF-15`, or Workflow Run summary with an `X` button to **detach/clear context** for general chat) + `GEMINI_MODEL` info pill + daily quota indicator (e.g., `12/50 today`).
    - **Message Stream**: User bubbles (`#181C26`) and Assistant responses (sanitized Markdown + `shiki` code blocks + streaming `#06B6D4` pulse dot).
    - **Mandatory Review Disclaimer**: Subtle persistent caption above/below composer: *"AI-generated code and diagnoses should be reviewed before production use."*
    - **Bottom Composer**: Auto-expanding textarea (`Enter` sends prompt, `Shift+Enter` inserts newline), Prompt Starter Chips (`Explain Code`, `Write Tests`, `Debug Error`, `Draft PR`), `Send` / `Stop` button.
- **Slide-Over Drawer (`440px`)**: Identical chat & composer component launched from Topbar **`Ask AI`**, Task Drawer, Bug Drawer, or Failed CI Run with context automatically attached.
- **Role Behavior (`Viewer`)**: `Viewer` users can browse and read saved `ai_conversations` for their projects, while `+ New Chat`, conversation rename/delete, prompt starters, and the message composer are disabled/replaced by a clear read-only notice (*"Viewers have read-only access to AI history"*).
- **UI States**:
  - *Loading*: Conversation list & message history skeletons; incremental SSE streaming tokens with `Stop` button.
  - *Empty Chat*: Welcome card with 4 clickable prompt starter cards tailored to active project tech stack.
  - *Success*: Completed stream persists automatically and updates conversation list title/timestamp.
  - *Error / Quota (`429` / `502` / Offline)*: Keeps unsent prompt intact in composer, shows clear rate-limit/quota or retry banner.

---

## Screen 9: DevOps Center (`/projects/:projectId/devops`)

- **Layout Structure**:
  1. **Top Summary Row (2 cards desktop/tablet, stacked mobile)**:
     - **Repository Overview Card**: `owner/repo`, default branch, visibility badge, open PR count, `Sync Now` button (`Admin`/`Member`), webhook status indicator (`Connected` / `Not Configured`).
     - **Deployment Environments Card**: `Production` & `Staging` tiles showing live status (`Active` / `In Progress` / `Failed`), commit SHA (`JetBrains Mono`), version tag, deployer, and timestamp (updated live via SSE within `< 10s`).
  2. **Tabbed Lower Workspace**: `Workflow Runs` | `Pull Requests` | `Commits` + Module Search/Filter input.
     - **Workflow Runs Tab**: List/Table of GitHub Actions runs (`Status`, `Workflow Name`, `Branch`, `Event`, `Duration`, `Actor`, `Time`). Failed runs feature a Violet **`Diagnose Failure with AI`** button (hidden/disabled for `Viewer`). `[v1.1]` shows `Run Workflow` (`workflow_dispatch`) button.
     - **Pull Requests & Commits Tabs**: Shows branch/PR number, author, status (`Open`/`Merged`), and linked DevFlow issue pill (`DF-14` clickable to open Task/Bug drawer).
  3. **Run Detail / Failure Diagnosis Panel**: Expandable drawer/panel showing failed step summary, truncated monospace log excerpt (`overflow-x-auto`), and AI remediation output.
- **Responsive Behavior**: On `< 768px`, Workflow Runs & PR tables render as compact stacked cards; commit SHAs, branch names, and failure logs wrap or scroll inside `overflow-x-auto` boxes so mobile never overflows horizontally.
- **UI States**:
  - *Loading*: Summary card skeletons + 5 run row skeletons.
  - *Empty (Unlinked Repo)*: Clear CTA (`"Connect a GitHub Repository in Project Settings"` for `Owner/Admin`, or informative note for `Member`/`Viewer`).
  - *Success*: Toast on manual `Sync Now` completion; live SSE badge update on webhook receipt.
  - *Error*: GitHub API sync failure or AI log diagnosis error banner with `Retry`.

---

## Screen 10: Team Management (`/projects/:projectId/team`)

- **Layout Structure**: Accessible to all project roles (`Owner`, `Admin`, `Member`, `Viewer`); two stacked cards (`960px` max width):
  1. **Invite Teammates Card (`Owner/Admin` only)**: Role selector (`Admin`, `Member`, `Viewer`), optional Email field (if SMTP enabled), **`Generate Invite Link`** button -> displays copyable single-use `/invite/:token` URL + pending invites table (role, expiry, `Revoke` action).
  2. **Project Members Table**: Avatar, Name, `@username`, Email, Role badge / `<Select>` dropdown (`Owner/Admin` can change roles or remove members; cannot demote/remove sole `Owner/Admin`).
- **User Interactions**: Copy invite link with `"Copied!"` toast; change member role (backend increments `token_version` and enforces updated RBAC immediately).
- **UI States**:
  - *Loading*: Roster & invites table skeletons.
  - *Empty*: Pending invites section shows `"No active invites"` when empty.
  - *Success*: `"Invite link generated"`, `"Role updated"`, or `"Member removed"` toast.
  - *Error / Role-Restricted*: `Member`/`Viewer` see the Roster read-only with invite controls hidden; error toast if attempting to remove/demote the last Admin.

---

## Screen 11: Notifications (`/notifications` + Topbar Bell Popover)

- **Layout Structure**:
  - **Topbar Popover (`380px` desktop)**: Latest 8 notifications, `Mark all as read` button, `"View all notifications"` link.
  - **Full Page (`/notifications`, `840px` max width)**: Filter tabs (`All` | `Unread`), `Mark all as read` button, grouped list (`Today`, `Earlier`).
- **Components**: Notification Row (Unread Indigo dot, Event Icon — `@mention`, `Assignment`, `CI Failure`, `Deployment` — Title, Project Badge, Relative timestamp).
- **User Interactions**: Live SSE updates increment Bell badge; clicking a row marks it read (`PATCH /api/v1/notifications/:id/read`) and routes directly to the target Task, Bug, or DevOps Run.
- **UI States**:
  - *Loading*: Skeleton notification rows on initial load.
  - *Empty*: `"You're all caught up"` centered empty state.
  - *Success*: Instant unread count decrement on read / `"All notifications marked as read"`.
  - *Error*: Inline retry alert if fetching or marking read fails.

---

## Screen 12: Settings (`/settings` & `/projects/:projectId/settings`)

- **User Settings (`/settings`)**:
  - **Profile Tab**: Name, `@username` (unique handle), Avatar URL, GitHub username display (`[v1.1]` GitHub OAuth connection card).
  - **Security & Session Tab**: Change Password (`Current`, `New`, `Confirm`), Sign Out Everywhere (increments `token_version`), PWA Cache Status (`Clear Offline Cache` utility).
  - **Usage & Theme Tab**: Read-only `Dark Mode (v1.0)` indicator + AI daily quota usage summary (`X / Y requests today`).
- **Project Settings (`/projects/:projectId/settings`, `Owner/Admin` only)**:
  - **General**: Edit Project Name, Description, Tech Stack tags, Status (`Active`, `On Hold`, `Archived`).
  - **GitHub & Webhooks**: `owner/repo`, GitHub PAT input (masked once saved; `Test Connection` button), read-only **Project Webhook URL** (`/api/v1/webhooks/github/:projectId`) + **Deploy Webhook URL** (`/api/v1/webhooks/deploy/:projectId`) with copy buttons and secret regeneration option.
  - **Danger Zone**: Archive Project / Delete Project (requires typing project key e.g. `DF` to confirm).
- **UI States**:
  - *Loading*: Tab form skeleton while loading project/user settings.
  - *Success*: `"Profile updated"`, `"Password changed"`, `"GitHub connection verified"`, `"Project settings saved"`, or `"Offline cache cleared"` toasts.
  - *Error*: Inline validation errors (wrong current password, invalid GitHub PAT, duplicate `@username`).
  - *Role-Restricted (`403`)*: Non-Admin users navigating directly to `/projects/:projectId/settings` see the `403 Access Restricted` fallback screen.

---

## System & Error Fallback Screens

- **`403 Access Restricted`**: Shown when a non-Admin accesses `/projects/:projectId/settings` or an unauthorized route. Displays `ShieldAlert` icon, concise explanation, and primary CTA `"Back to Project Overview"` (or `"Go to Dashboard"`).
- **`404 Not Found` (and Non-Member Project Isolation)**: Shown for unknown routes, deleted items, or projects where the user has no membership (`AC-AUTH-03`). Displays neutral `"Page or resource not found"` message (never leaking whether a restricted project exists) + `"Return to Dashboard"` CTA.
- **Unexpected Error Boundary**: Root/route-level fallback UI catching unexpected client render errors with a calm dark card, `"Something went wrong"` message, `"Reload App"` button, and `"Back to Dashboard"` link.
