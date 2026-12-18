import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { BrowserRouter, Link, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { queryClient } from '@/lib/queryClient';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { BugsPage } from '@/pages/BugsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DevopsCenterPage } from '@/pages/DevopsCenterPage';
import { InviteAcceptPage } from '@/pages/InviteAcceptPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotificationsPage } from '@/pages/NotificationsPage';
import { ProjectOverviewPage } from '@/pages/ProjectOverviewPage';
import { ProjectSettingsPage } from '@/pages/ProjectSettingsPage';
import { ProjectsPage } from '@/pages/ProjectsPage';
import { ProjectTeamPage } from '@/pages/ProjectTeamPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { TasksPage } from '@/pages/TasksPage';

function FullScreenAuthLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#090B10] text-[#A1A7B5]">
      <div className="flex items-center gap-2.5 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-[#6366F1]" />
        <span>Loading workspace...</span>
      </div>
    </div>
  );
}

function ProtectedShell({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <FullScreenAuthLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/dashboard';

  if (isLoading) {
    return <FullScreenAuthLoader />;
  }

  if (user) {
    return <Navigate to={safeRedirect} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedShell>
                  <DashboardPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects"
              element={
                <ProtectedShell>
                  <ProjectsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/overview"
              element={
                <ProtectedShell>
                  <ProjectOverviewPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/tasks"
              element={
                <ProtectedShell>
                  <TasksPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/bugs"
              element={
                <ProtectedShell>
                  <BugsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/devops"
              element={
                <ProtectedShell>
                  <DevopsCenterPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/team"
              element={
                <ProtectedShell>
                  <ProjectTeamPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/projects/:projectId/settings"
              element={
                <ProtectedShell>
                  <ProjectSettingsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/ai"
              element={
                <ProtectedShell>
                  <AiAssistantPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedShell>
                  <NotificationsPage />
                </ProtectedShell>
              }
            />
            <Route path="/invite/:token" element={<InviteAcceptPage />} />
            <Route
              path="/settings"
              element={
                <ProtectedShell>
                  <SettingsPage />
                </ProtectedShell>
              }
            />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="*"
              element={
                <ProtectedShell>
                  <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 p-10 text-center">
                    <span className="font-mono text-2xl font-semibold text-[#6366F1]">404</span>
                    <h2 className="text-lg font-semibold text-[#F4F5F7]">Page Not Found</h2>
                    <p className="text-xs text-[#A1A7B5]">
                      The workspace route you requested does not exist.
                    </p>
                    <Button asChild size="sm">
                      <Link to="/dashboard">Back to Dashboard</Link>
                    </Button>
                  </div>
                </ProtectedShell>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}
