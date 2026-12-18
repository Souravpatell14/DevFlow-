import { useMemo, useState, type ReactNode } from 'react';
import { Link, matchPath, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bug,
  CheckCheck,
  CheckSquare,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sliders,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useRealtimeEvents,
} from '@/hooks/useCollaboration';
import { useProjectOverview, useProjects } from '@/hooks/useProjects';
import { getLastActiveProjectId, setLastActiveProjectId } from '@/lib/projectSession';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const GLOBAL_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'AI Assistant', to: '/ai', icon: Sparkles },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Settings', to: '/settings', icon: Settings },
];

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);

  const { connected: sseConnected } = useRealtimeEvents(Boolean(user));
  const { data: notifData } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const unreadCount = notifData?.unreadCount ?? 0;

  const projectRouteMatch = matchPath('/projects/:projectId/:section', location.pathname);
  const routeProjectId = projectRouteMatch?.params.projectId;
  const routeSection = projectRouteMatch?.params.section ?? 'overview';

  const { data: accessibleProjects = [] } = useProjects();
  const { data: activeProjectOverview } = useProjectOverview(routeProjectId);

  const resolvedMobileProjectId = useMemo(() => {
    if (routeProjectId) return routeProjectId;
    const saved = getLastActiveProjectId();
    if (saved && accessibleProjects.some((p) => p.id === saved)) {
      return saved;
    }
    return accessibleProjects[0]?.id ?? null;
  }, [routeProjectId, accessibleProjects]);

  const activeProjectRole = useMemo(() => {
    if (activeProjectOverview) return activeProjectOverview.project.userRole;
    if (!routeProjectId) return null;
    return accessibleProjects.find((p) => p.id === routeProjectId)?.userRole ?? null;
  }, [activeProjectOverview, routeProjectId, accessibleProjects]);

  const projectNavItems = useMemo<NavItem[]>(() => {
    if (!routeProjectId) return [];
    const items: NavItem[] = [
      { label: 'Overview', to: `/projects/${routeProjectId}/overview`, icon: LayoutGrid },
      { label: 'Tasks & Board', to: `/projects/${routeProjectId}/tasks`, icon: CheckSquare },
      { label: 'Bugs', to: `/projects/${routeProjectId}/bugs`, icon: Bug },
      { label: 'DevOps Center', to: `/projects/${routeProjectId}/devops`, icon: GitBranch },
      { label: 'Team', to: `/projects/${routeProjectId}/team`, icon: Users },
    ];
    if (activeProjectRole === 'Owner' || activeProjectRole === 'Admin') {
      items.push({
        label: 'Project Settings',
        to: `/projects/${routeProjectId}/settings`,
        icon: Sliders,
      });
    }
    return items;
  }, [routeProjectId, activeProjectRole]);

  const pageTitle = useMemo(() => {
    if (routeProjectId) {
      const projName =
        activeProjectOverview?.project.name ??
        accessibleProjects.find((p) => p.id === routeProjectId)?.name;
      const sectionLabel =
        projectNavItems.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Project';
      return projName ? `${projName} · ${sectionLabel}` : sectionLabel;
    }
    const globalMatch = GLOBAL_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
    return globalMatch?.label ?? 'DevFlow';
  }, [
    routeProjectId,
    activeProjectOverview,
    accessibleProjects,
    projectNavItems,
    location.pathname,
  ]);

  function handleProjectSwitch(nextProjectId: string) {
    if (!nextProjectId) return;
    setLastActiveProjectId(nextProjectId);
    const targetProject = accessibleProjects.find((p) => p.id === nextProjectId);
    const targetRole = targetProject?.userRole;

    const canKeepSection =
      Boolean(routeProjectId) &&
      (routeSection !== 'settings' ||
        targetRole === 'Owner' ||
        targetRole === 'Admin');

    const targetPath =
      routeProjectId && canKeepSection
        ? `/projects/${nextProjectId}/${routeSection}`
        : `/projects/${nextProjectId}/overview`;

    setMobileMenuOpen(false);
    navigate(targetPath);
  }

  const mobileTasksTarget = resolvedMobileProjectId
    ? `/projects/${resolvedMobileProjectId}/tasks`
    : '/projects';

  return (
    <div className="flex min-h-dvh w-full bg-[#090B10] text-[#F4F5F7]">
      {/* Desktop / Tablet Persistent Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'hidden md:flex md:flex-col md:shrink-0 border-r border-[#262B38] bg-[#11141C] transition-[width] duration-150',
          sidebarCollapsed ? 'md:w-16' : 'md:w-60'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#262B38] px-3">
          {!sidebarCollapsed && (
            <Link to="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6366F1] text-xs font-bold text-white">
                DF
              </span>
              <span className="text-[15px] text-[#F4F5F7]">DevFlow</span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className={cn(sidebarCollapsed && 'mx-auto')}
          >
            {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-2">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]">
                Workspace
              </p>
            )}
            {GLOBAL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.to === '/projects'
                  ? location.pathname === '/projects'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                    active
                      ? 'bg-[#6366F1]/14 text-[#F4F5F7]'
                      : 'text-[#A1A7B5] hover:bg-[#181C26] hover:text-[#F4F5F7]',
                    sidebarCollapsed && 'justify-center px-0'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active && item.to === '/ai'
                        ? 'text-[#8B5CF6]'
                        : active
                          ? 'text-[#6366F1]'
                          : 'text-[#8B92A5]'
                    )}
                    strokeWidth={1.75}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>

          {routeProjectId ? (
            <div className="space-y-1 border-t border-[#262B38] pt-3">
              {!sidebarCollapsed && accessibleProjects.length > 0 ? (
                <div className="px-1.5 pb-2">
                  <label
                    htmlFor="sidebar-project-switcher"
                    className="mb-1 block px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]"
                  >
                    Active Project
                  </label>
                  <select
                    id="sidebar-project-switcher"
                    value={routeProjectId}
                    onChange={(e) => handleProjectSwitch(e.target.value)}
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs font-medium text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
                  >
                    {accessibleProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.key} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {projectNavItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                      active
                        ? 'bg-[#6366F1]/14 text-[#F4F5F7]'
                        : 'text-[#A1A7B5] hover:bg-[#181C26] hover:text-[#F4F5F7]',
                      sidebarCollapsed && 'justify-center px-0'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        active ? 'text-[#6366F1]' : 'text-[#8B92A5]'
                      )}
                      strokeWidth={1.75}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ) : null}
        </nav>

        <div className="border-t border-[#262B38] p-3">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#F4F5F7]">
                  {user?.name ?? 'Developer'}
                </p>
                <p className="truncate font-mono text-[11px] text-[#8B92A5]">
                  @{user?.username ?? 'user'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => void logout()}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void logout()}
              className="mx-auto flex"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#090B10]/70 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#262B38] bg-[#11141C]">
            <div className="flex h-13 items-center justify-between border-b border-[#262B38] px-4">
              <span className="flex items-center gap-2 font-semibold">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6366F1] text-xs font-bold text-white">
                  DF
                </span>
                <span>DevFlow</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="min-h-[44px] min-w-[44px]"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X />
              </Button>
            </div>
            <nav className="flex-1 space-y-4 overflow-y-auto p-3">
              <div className="space-y-1">
                {GLOBAL_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.to === '/projects'
                      ? location.pathname === '/projects'
                      : location.pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex min-h-[44px] items-center gap-3 rounded-md px-3 text-[13px] font-medium transition-colors',
                        active
                          ? 'bg-[#6366F1]/14 text-[#F4F5F7]'
                          : 'text-[#A1A7B5] hover:bg-[#181C26] hover:text-[#F4F5F7]'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              {routeProjectId ? (
                <div className="space-y-1 border-t border-[#262B38] pt-3">
                  {accessibleProjects.length > 0 ? (
                    <div className="pb-2">
                      <label
                        htmlFor="mobile-project-switcher"
                        className="mb-1 block px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]"
                      >
                        Project
                      </label>
                      <select
                        id="mobile-project-switcher"
                        value={routeProjectId}
                        onChange={(e) => handleProjectSwitch(e.target.value)}
                        className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
                      >
                        {accessibleProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.key} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {projectNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname.startsWith(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          'flex min-h-[44px] items-center gap-3 rounded-md px-3 text-[13px] font-medium transition-colors',
                          active
                            ? 'bg-[#6366F1]/14 text-[#F4F5F7]'
                            : 'text-[#A1A7B5] hover:bg-[#181C26] hover:text-[#F4F5F7]'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </nav>
            <div className="border-t border-[#262B38] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#F4F5F7]">
                    {user?.name ?? 'Developer'}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#8B92A5]">
                    @{user?.username ?? 'user'}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="min-h-[44px] min-w-[44px]"
                  aria-label="Sign out"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-[52px] md:h-14 items-center justify-between gap-3 border-b border-[#262B38] bg-[#090B10]/95 px-4 backdrop-blur-sm">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="min-h-[44px] min-w-[44px] shrink-0 md:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu />
            </Button>
            <h1 className="truncate text-[15px] font-medium text-[#F4F5F7]">{pageTitle}</h1>
          </div>

          <div className="relative flex shrink-0 items-center gap-2">
            <span
              title={sseConnected ? 'Live real-time sync connected' : 'Connecting real-time sync'}
              className={cn(
                'hidden h-2 w-2 rounded-full sm:inline-block',
                sseConnected ? 'bg-[#10B981]' : 'bg-[#6E7585]'
              )}
            />

            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Notifications"
                onClick={() => setNotifPopoverOpen((prev) => !prev)}
                className="relative min-h-[40px] min-w-[40px]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#6366F1] px-1 text-[10px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </Button>

              {notifPopoverOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifPopoverOpen(false)}
                  />
                  <div className="absolute right-0 top-12 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-[#262B38] bg-[#11141C] shadow-2xl">
                    <div className="flex items-center justify-between border-b border-[#262B38] px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-[#F4F5F7]">
                        Notifications ({unreadCount})
                      </span>
                      {unreadCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => markAllRead.mutate()}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#818CF8] hover:underline"
                        >
                          <CheckCheck className="h-3 w-3" />
                          <span>Mark all read</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="max-h-72 divide-y divide-[#1B1F2B] overflow-y-auto">
                      {!notifData || notifData.notifications.length === 0 ? (
                        <p className="p-4 text-center text-xs text-[#8B92A5]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifData.notifications.slice(0, 6).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (!item.isRead) markRead.mutate(item.id);
                              setNotifPopoverOpen(false);
                              navigate(item.linkPath);
                            }}
                            className={cn(
                              'block w-full cursor-pointer px-3.5 py-2.5 text-left text-xs hover:bg-[#181C26]',
                              !item.isRead && 'bg-[#6366F1]/8'
                            )}
                          >
                            <p className="line-clamp-2 font-medium text-[#F4F5F7]">{item.title}</p>
                            <p className="mt-1 text-[10px] text-[#8B92A5]">
                              {new Date(item.createdAt).toLocaleString()}
                            </p>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="border-t border-[#262B38] p-2 text-center">
                      <Link
                        to="/notifications"
                        onClick={() => setNotifPopoverOpen(false)}
                        className="block rounded py-1 text-xs font-medium text-[#818CF8] hover:bg-[#181C26]"
                      >
                        View all notifications
                      </Link>
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <Button variant="ai" size="sm" asChild className="min-h-[36px]">
              <Link to="/ai">
                <Sparkles />
                <span className="hidden sm:inline">Ask AI</span>
              </Link>
            </Button>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 pb-20 md:pb-8">{children}</main>

        {/* Mobile Sticky Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex h-[60px] items-center justify-around border-t border-[#262B38] bg-[#11141C] px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <Link
            to="/dashboard"
            className={cn(
              'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium',
              location.pathname.startsWith('/dashboard') ? 'text-[#818CF8]' : 'text-[#8B92A5]'
            )}
          >
            <LayoutDashboard className="h-4 w-4" strokeWidth={1.75} />
            <span>Home</span>
          </Link>

          <Link
            to="/projects"
            className={cn(
              'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium',
              location.pathname === '/projects' ? 'text-[#818CF8]' : 'text-[#8B92A5]'
            )}
          >
            <FolderKanban className="h-4 w-4" strokeWidth={1.75} />
            <span>Projects</span>
          </Link>

          <Link
            to={mobileTasksTarget}
            className={cn(
              'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium',
              location.pathname.includes('/tasks') ? 'text-[#818CF8]' : 'text-[#8B92A5]'
            )}
          >
            <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
            <span>Tasks</span>
          </Link>

          <Link
            to="/ai"
            className={cn(
              'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium',
              location.pathname.startsWith('/ai') ? 'text-[#818CF8]' : 'text-[#8B92A5]'
            )}
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            <span>AI</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[11px] font-medium text-[#8B92A5]"
          >
            <Menu className="h-4 w-4" strokeWidth={1.75} />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
