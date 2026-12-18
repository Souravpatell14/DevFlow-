import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, Users } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, apiGet, apiPost } from '@/lib/api';

interface InvitePreview {
  projectId: string;
  projectName: string;
  projectKey: string;
  role: 'Admin' | 'Member' | 'Viewer';
  requiresEmailMatch: boolean;
  status: 'pending' | 'accepted' | 'expired';
  expiresAt: string;
}

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['invite-preview', token],
    queryFn: () => apiGet<{ invite: InvitePreview }>(`/api/v1/invites/${token}`),
    enabled: Boolean(token),
    retry: false,
  });

  const acceptMutation = useMutation({
    mutationFn: () => apiPost<{ ok: boolean; projectId: string }>(`/api/v1/invites/${token}/accept`),
    onSuccess: async (res) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      navigate(`/projects/${res.projectId}/overview`, { replace: true });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to accept invitation.');
    },
  });

  const redirectTarget = encodeURIComponent(`/invite/${token ?? ''}`);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#090B10] p-4 text-[#F4F5F7]">
      <Card className="w-full max-w-md border-[#262B38] bg-[#11141C]">
        <CardHeader>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6366F1] text-xs font-bold text-white">
              DF
            </span>
            <CardTitle>Project Invitation</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading || isAuthLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : isError || !data ? (
            <div className="space-y-3 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#EF4444]/35 bg-[#EF4444]/10 text-[#EF4444]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-[#F4F5F7]">Invitation Not Found</p>
              <p className="text-xs text-[#A1A7B5]">
                This link may have been revoked or mistyped. Ask a project admin to generate a fresh
                single-use invite link.
              </p>
              <Button variant="secondary" asChild>
                <Link to="/dashboard">Go to Dashboard</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs text-[#A1A7B5]">
                    {data.invite.projectKey}
                  </span>
                  <Badge variant="primary">{data.invite.role} Access</Badge>
                </div>
                <h3 className="text-base font-semibold text-[#F4F5F7]">
                  {data.invite.projectName}
                </h3>
                <p className="text-xs text-[#8B92A5]">
                  Expires {new Date(data.invite.expiresAt).toLocaleDateString()}
                  {data.invite.requiresEmailMatch ? ' · Email-restricted invite' : ''}
                </p>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
                >
                  {errorMsg}
                </div>
              ) : null}

              {data.invite.status === 'accepted' ? (
                <div className="space-y-3 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 p-3 text-xs text-[#6EE7B7]">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>This single-use invitation has already been accepted.</span>
                  </div>
                  <Button variant="secondary" size="sm" asChild>
                    <Link to={`/projects/${data.invite.projectId}/overview`}>Open Project</Link>
                  </Button>
                </div>
              ) : data.invite.status === 'expired' ? (
                <div className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs text-[#FCD34D]">
                  This invite link has expired. Request a new invite from a project admin.
                </div>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#A1A7B5]">
                    Sign in or create an account to accept this invitation.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button asChild className="flex-1">
                      <Link to={`/login?redirect=${redirectTarget}`}>Sign In to Join</Link>
                    </Button>
                    <Button variant="secondary" asChild className="flex-1">
                      <Link to={`/register?redirect=${redirectTarget}`}>Create Account</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#A1A7B5]">
                    <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                    <span>
                      Signed in as <strong className="text-[#F4F5F7]">{user.email}</strong>
                    </span>
                  </div>
                  <Button
                    className="w-full"
                    disabled={acceptMutation.isPending}
                    onClick={() => acceptMutation.mutate()}
                  >
                    {acceptMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Joining Project...</span>
                      </>
                    ) : (
                      <>
                        <Users className="h-4 w-4" />
                        <span>Accept Invitation</span>
                      </>
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
