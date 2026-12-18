import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Loader2, LogOut, ShieldCheck, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, apiPatch, apiPost } from '@/lib/api';

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [githubUsername, setGithubUsername] = useState(user?.githubUsername ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileFeedback(null);
    setProfileSaving(true);
    try {
      await apiPatch('/api/v1/auth/profile', {
        name: name.trim(),
        username: username.trim().toLowerCase(),
        githubUsername: githubUsername.trim() ? githubUsername.trim() : null,
      });
      await refreshUser();
      setProfileFeedback({ type: 'success', message: 'Profile updated successfully.' });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Failed to update profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordFeedback(null);
    setPasswordSaving(true);
    try {
      await apiPost('/api/v1/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordFeedback({
        type: 'success',
        message: 'Password changed. All previous sessions have been revoked.',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Failed to change password.',
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#F4F5F7]">Settings</h2>
          <p className="mt-1 text-sm text-[#A1A7B5]">
            Manage your profile handle, password, and active sessions.
          </p>
        </div>
        <Badge variant="default">Dark Mode (v1.0)</Badge>
      </div>

      {/* Profile Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
            <CardTitle>Profile</CardTitle>
          </div>
          <span className="font-mono text-xs text-[#8B92A5]">{user?.email}</span>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            {profileFeedback ? (
              <div
                role={profileFeedback.type === 'error' ? 'alert' : 'status'}
                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                  profileFeedback.type === 'success'
                    ? 'border-[#10B981]/30 bg-[#10B981]/12 text-[#10B981]'
                    : 'border-[#EF4444]/30 bg-[#EF4444]/12 text-[#FCA5A5]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{profileFeedback.message}</span>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="set-name" className="block text-xs font-medium text-[#A1A7B5]">
                  Full Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="set-username" className="block text-xs font-medium text-[#A1A7B5]">
                  Username (@handle)
                </label>
                <input
                  id="set-username"
                  type="text"
                  required
                  pattern="^[a-z0-9_]+$"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] px-3 font-mono text-sm text-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-github" className="block text-xs font-medium text-[#A1A7B5]">
                GitHub Username (optional)
              </label>
              <input
                id="set-github"
                type="text"
                value={githubUsername}
                onChange={(e) => setGithubUsername(e.target.value)}
                placeholder="octocat"
                className="h-9 w-full max-w-sm rounded-md border border-[#262B38] bg-[#0D1017] px-3 font-mono text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
              />
            </div>

            <Button type="submit" size="sm" disabled={profileSaving}>
              {profileSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Save Profile</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Security & Sessions */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" strokeWidth={1.75} />
            <CardTitle>Security &amp; Sessions</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
            {passwordFeedback ? (
              <div
                role={passwordFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-md border px-3 py-2 text-xs ${
                  passwordFeedback.type === 'success'
                    ? 'border-[#10B981]/30 bg-[#10B981]/12 text-[#10B981]'
                    : 'border-[#EF4444]/30 bg-[#EF4444]/12 text-[#FCA5A5]'
                }`}
              >
                {passwordFeedback.message}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="cur-pw" className="block text-xs font-medium text-[#A1A7B5]">
                  Current Password
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-pw" className="block text-xs font-medium text-[#A1A7B5]">
                  New Password
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
              </div>
            </div>

            <Button type="submit" variant="secondary" size="sm" disabled={passwordSaving}>
              {passwordSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              <span>Update Password</span>
            </Button>
          </form>

          <div className="flex flex-col items-start justify-between gap-3 border-t border-[#1B1F2B] pt-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-[#F4F5F7]">Sign out everywhere</p>
              <p className="text-xs text-[#8B92A5]">
                Invalidates all active JWT sessions and clears local PWA cache storage.
              </p>
            </div>
            <Button variant="destructive" size="sm" onClick={() => void logout(true)}>
              <LogOut className="h-4 w-4" />
              <span>Sign Out All Sessions</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
