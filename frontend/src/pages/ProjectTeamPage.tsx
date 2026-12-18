import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ModalShell } from '@/components/ui/ModalShell';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-panels';
import { useAuth } from '@/hooks/useAuth';
import {
  useCreateProjectInvite,
  useProjectInvites,
  useRevokeProjectInvite,
} from '@/hooks/useCollaboration';
import { useProjectMembers } from '@/hooks/useProjects';
import { ApiError, apiDelete, apiPatch } from '@/lib/api';
import { setLastActiveProjectId } from '@/lib/projectSession';
import type { ProjectRole } from '@/types/project';

const ASSIGNABLE_ROLES: Array<'Admin' | 'Member' | 'Viewer'> = ['Admin', 'Member', 'Viewer'];

export function ProjectTeamPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    if (projectId) setLastActiveProjectId(projectId);
  }, [projectId]);

  const { data, isLoading, isError, refetch } = useProjectMembers(projectId);
  const canManage = data ? data.userRole === 'Owner' || data.userRole === 'Admin' : false;
  const { data: invites = [] } = useProjectInvites(projectId, canManage);

  const createInvite = useCreateProjectInvite(projectId);
  const revokeInvite = useRevokeProjectInvite(projectId);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteRole, setInviteRole] = useState<'Admin' | 'Member' | 'Viewer'>('Member');
  const [inviteEmail, setInviteEmail] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const changeRole = useMutation({
    mutationFn: ({ targetUserId, role }: { targetUserId: string; role: 'Admin' | 'Member' | 'Viewer' }) =>
      apiPatch(`/api/v1/projects/${projectId}/members/${targetUserId}`, { role }),
    onSuccess: async () => {
      setErrorMsg(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-members', projectId] }),
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
      ]);
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update role.'),
  });

  const removeMember = useMutation({
    mutationFn: (targetUserId: string) =>
      apiDelete(`/api/v1/projects/${projectId}/members/${targetUserId}`),
    onSuccess: async () => {
      setErrorMsg(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-members', projectId] }),
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
      ]);
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to remove member.'),
  });

  async function handleGenerateInvite(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setCopied(false);
    try {
      const res = await createInvite.mutateAsync({
        role: inviteRole,
        email: inviteEmail.trim() || null,
        expiresInDays: 7,
      });
      const fullUrl = `${window.location.origin}${res.invitePath}`;
      setGeneratedUrl(fullUrl);
      setInviteEmail('');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to generate invite link.');
    }
  }

  async function handleCopy() {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1100px] space-y-4 p-4 md:p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState
          title="Unable to load project team"
          message="Could not retrieve members for this project."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  function roleBadgeVariant(role: ProjectRole): 'primary' | 'info' | 'default' {
    if (role === 'Owner') return 'primary';
    if (role === 'Admin') return 'info';
    return 'default';
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Project Team</h2>
          <p className="text-sm text-[#A1A7B5]">
            Role-based access controls and single-use invitation links for your project workspace.
          </p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              setGeneratedUrl(null);
              setInviteOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            <span>Generate Invite Link</span>
          </Button>
        ) : null}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#6366F1]" />
            <CardTitle>Members ({data.members.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {data.members.map((member) => {
            const isOwner = member.role === 'Owner';
            const isSelf = member.id === user?.id;

            return (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-[#F4F5F7]">{member.name}</p>
                    {isSelf ? <Badge variant="default">You</Badge> : null}
                    <Badge variant={roleBadgeVariant(member.role)}>{member.role}</Badge>
                  </div>
                  <p className="truncate text-xs text-[#8B92A5]">
                    <span className="font-mono">@{member.username}</span> · {member.email}
                  </p>
                </div>

                {canManage && !isOwner ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      disabled={changeRole.isPending}
                      onChange={(e) =>
                        changeRole.mutate({
                          targetUserId: member.id,
                          role: e.target.value as 'Admin' | 'Member' | 'Viewer',
                        })
                      }
                      className="h-9 rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7]"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    {!isSelf ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${member.name}`}
                        disabled={removeMember.isPending}
                        onClick={() => removeMember.mutate(member.id)}
                        className="text-[#8B92A5] hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                ) : isOwner ? (
                  <span className="inline-flex items-center gap-1 text-xs text-[#8B92A5]">
                    <Shield className="h-3.5 w-3.5 text-[#818CF8]" />
                    <span>Project Owner</span>
                  </span>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#818CF8]" />
              <CardTitle>Single-Use Invite History ({invites.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.length === 0 ? (
              <p className="text-xs text-[#8B92A5]">
                No invite links created yet. Generate a signed link above to invite collaborators.
              </p>
            ) : (
              invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="default">{inv.role}</Badge>
                      <Badge
                        variant={
                          inv.status === 'accepted'
                            ? 'success'
                            : inv.status === 'expired'
                              ? 'warning'
                              : 'primary'
                        }
                      >
                        {inv.status}
                      </Badge>
                      <span className="text-[#CBD5E1]">
                        {inv.email ? inv.email : 'Anyone with the link'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8B92A5]">
                      Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>

                  {inv.status !== 'accepted' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={revokeInvite.isPending}
                      onClick={() => revokeInvite.mutate(inv.id)}
                      className="text-[#8B92A5] hover:text-[#EF4444]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Revoke</span>
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      <ModalShell
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Generate Single-Use Invite Link"
        subtitle="Creates a signed 7-day invitation URL that becomes invalid immediately after acceptance."
        size="sm"
      >
        <form onSubmit={(e) => void handleGenerateInvite(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="invite-role" className="block text-xs font-medium text-[#F4F5F7]">
              Assigned Role
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'Admin' | 'Member' | 'Viewer')}
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
            >
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="invite-email" className="block text-xs font-medium text-[#F4F5F7]">
              Restrict to Email (Optional)
            </label>
            <input
              id="invite-email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585]"
            />
          </div>

          {generatedUrl ? (
            <div className="space-y-2 rounded-md border border-[#10B981]/35 bg-[#10B981]/10 p-3">
              <p className="text-xs font-medium text-[#6EE7B7]">
                Invite Link Ready (copy now — shown only once):
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={generatedUrl}
                  className="h-9 flex-1 rounded border border-[#262B38] bg-[#090B10] px-2.5 font-mono text-xs text-[#F4F5F7]"
                />
                <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopy()}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[#262B38] pt-4">
            <Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={createInvite.isPending}>
              {createInvite.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>Create Invite Link</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
