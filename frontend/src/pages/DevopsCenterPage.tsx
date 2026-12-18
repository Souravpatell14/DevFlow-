import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Link2,
  Loader2,
  PlayCircle,
  RefreshCw,
  Rocket,
  Sparkles,
  Unlink,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { useConnectGithub, useDisconnectGithub, useProjectDevops } from '@/hooks/useDevops';
import { ApiError } from '@/lib/api';
import { setLastActiveProjectId } from '@/lib/projectSession';

type DevopsTab = 'overview' | 'commits' | 'actions' | 'deployments';

export function DevopsCenterPage() {
  const { projectId } = useParams<{ projectId: string }>();

  useEffect(() => {
    if (projectId) setLastActiveProjectId(projectId);
  }, [projectId]);

  const { data, isLoading, isError, refetch, isFetching } = useProjectDevops(projectId);
  const connectMutation = useConnectGithub(projectId);
  const disconnectMutation = useDisconnectGithub(projectId);

  const [tab, setTab] = useState<DevopsTab>('overview');
  const [repoInput, setRepoInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-5 p-4 md:p-6">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
        <ErrorState
          title="Unable to load DevOps Center"
          message="There was a problem loading GitHub & pipeline status for this project."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const isAdmin = data.userRole === 'Owner' || data.userRole === 'Admin';
  const fullWebhookUrl = `${window.location.origin}${data.webhookPath}`;
  const fullDeployWebhookUrl = `${window.location.origin}${data.deployWebhookPath}`;

  async function handleConnect(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setRevealedSecret(null);
    try {
      const res = await connectMutation.mutateAsync({
        githubRepo: repoInput.trim(),
        githubToken: tokenInput.trim() || undefined,
        webhookSecret: secretInput.trim() || undefined,
      });
      setRevealedSecret(res.webhookSecret);
      setTokenInput('');
      setSecretInput('');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to connect GitHub repository.');
    }
  }

  async function copyText(text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 1800);
  }

  function runBadgeVariant(conclusion: string | null, status: string) {
    if (status !== 'completed') return 'warning' as const;
    if (conclusion === 'success') return 'success' as const;
    if (conclusion === 'failure') return 'danger' as const;
    return 'default' as const;
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">DevOps Center</h2>
          <p className="text-xs text-[#A1A7B5]">
            Repository sync, commit/PR issue linking, GitHub Actions runs, and VPS deployments.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>Sync Status</span>
        </Button>
      </div>

      {data.githubSyncError ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3.5 text-xs text-[#FCD34D]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>GitHub REST sync notice: {data.githubSyncError}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Repository Connection Banner */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#38BDF8]" />
            <CardTitle>
              {data.githubRepo ? `Connected: ${data.githubRepo}` : 'Connect GitHub Repository'}
            </CardTitle>
          </div>
          {data.githubRepo && isAdmin ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={disconnectMutation.isPending}
              onClick={() => disconnectMutation.mutate()}
              className="text-[#8B92A5] hover:text-[#EF4444]"
            >
              <Unlink className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {data.githubRepo ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={data.hasPat ? 'success' : 'default'}>
                  {data.hasPat ? 'Encrypted PAT Active' : 'No PAT Stored (Public/Webhook Only)'}
                </Badge>
                <Badge variant={data.hasWebhookSecret ? 'primary' : 'warning'}>
                  {data.hasWebhookSecret ? 'HMAC-SHA256 Webhook Ready' : 'Webhook Secret Missing'}
                </Badge>
                {data.repoSummary ? (
                  <a
                    href={data.repoSummary.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#818CF8] hover:underline"
                  >
                    <span>Open on GitHub</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-md border border-[#262B38] bg-[#0D1017] p-3">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]">
                    GitHub Webhook Payload URL
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate font-mono text-xs text-[#F4F5F7]">
                      {fullWebhookUrl}
                    </code>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void copyText(fullWebhookUrl)}
                    >
                      {copiedWebhook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
                    </Button>
                  </div>
                </div>

                <div className="rounded-md border border-[#262B38] bg-[#0D1017] p-3">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Deployment Status Webhook URL
                  </p>
                  <code className="block truncate font-mono text-xs text-[#F4F5F7]">
                    {fullDeployWebhookUrl}
                  </code>
                </div>
              </div>

              {revealedSecret ? (
                <div className="rounded-md border border-[#10B981]/35 bg-[#10B981]/10 p-3 text-xs text-[#6EE7B7]">
                  <p className="font-semibold">
                    Webhook Secret (copy now — encrypted with AES-256-GCM at rest):
                  </p>
                  <code className="mt-1 block font-mono text-[#F4F5F7]">{revealedSecret}</code>
                </div>
              ) : null}
            </div>
          ) : isAdmin ? (
            <form onSubmit={(e) => void handleConnect(e)} className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="gh-repo" className="text-xs font-medium text-[#F4F5F7]">
                  Repository (`owner/repo`)
                </label>
                <input
                  id="gh-repo"
                  type="text"
                  required
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="org/devflow"
                  className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 font-mono text-xs text-[#F4F5F7]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="gh-pat" className="text-xs font-medium text-[#F4F5F7]">
                  GitHub PAT (Optional, Encrypted)
                </label>
                <input
                  id="gh-pat"
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="ghp_..."
                  className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 font-mono text-xs text-[#F4F5F7]"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label htmlFor="gh-secret" className="text-xs font-medium text-[#F4F5F7]">
                    Webhook Secret (Auto if empty)
                  </label>
                  <input
                    id="gh-secret"
                    type="text"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder="min 16 chars..."
                    className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 font-mono text-xs text-[#F4F5F7]"
                  />
                </div>
                <Button type="submit" disabled={connectMutation.isPending} className="h-10">
                  {connectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  <span>Connect</span>
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-[#8B92A5]">
              Ask a project Owner or Admin to connect a GitHub repository.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {(
          [
            ['overview', `Auto-Linked Issues (${data.links.length})`],
            ['commits', `Commits & PRs (${data.commits.length + data.pullRequests.length})`],
            ['actions', `Workflow Runs (${data.workflowRuns.length})`],
            ['deployments', `Deployments (${data.deployments.length})`],
          ] as Array<[DevopsTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-[38px] shrink-0 cursor-pointer rounded-md border px-3 text-xs font-medium ${
              tab === id
                ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
                : 'border-[#262B38] bg-[#11141C] text-[#A1A7B5]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' ? (
        data.links.length === 0 ? (
          <EmptyState
            icon={<GitCommitHorizontal className="h-5 w-5" />}
            title="No auto-linked commits or PRs yet"
            description="Include an issue key like DF-12 in commit messages or PR titles to link them automatically."
          />
        ) : (
          <div className="space-y-2">
            {data.links.map((link) => (
              <div
                key={link.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-[#262B38] bg-[#11141C] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-2.5 text-xs">
                  {link.linkType === 'pr' ? (
                    <GitPullRequest className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
                  ) : (
                    <GitCommitHorizontal className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  )}
                  <span className="font-mono text-[#A1A7B5]">{link.externalRef}</span>
                  <span className="truncate font-medium text-[#F4F5F7]">{link.title}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-[#8B92A5]">
                  <span>{link.author}</span>
                  <Badge variant="default">{link.entityType}</Badge>
                  {link.url ? (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#818CF8] hover:underline"
                    >
                      GitHub
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'commits' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Commits ({data.commits.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.commits.length === 0 ? (
                <p className="text-xs text-[#8B92A5]">No synced commits found.</p>
              ) : (
                data.commits.map((c) => (
                  <a
                    key={c.sha}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-md border border-[#1B1F2B] bg-[#0D1017] p-3 hover:border-[#363D4E]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#38BDF8]">{c.shortSha}</span>
                      <span className="text-[11px] text-[#8B92A5]">{c.author}</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-[#F4F5F7]">{c.message}</p>
                  </a>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pull Requests ({data.pullRequests.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.pullRequests.length === 0 ? (
                <p className="text-xs text-[#8B92A5]">No pull requests found.</p>
              ) : (
                data.pullRequests.map((pr) => (
                  <a
                    key={pr.number}
                    href={pr.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-md border border-[#1B1F2B] bg-[#0D1017] p-3 hover:border-[#363D4E]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#C4B5FD]">#{pr.number}</span>
                      <Badge variant={pr.merged ? 'ai' : pr.state === 'open' ? 'success' : 'default'}>
                        {pr.merged ? 'Merged' : pr.state}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-[#F4F5F7]">{pr.title}</p>
                    <p className="mt-1 font-mono text-[11px] text-[#8B92A5]">
                      {pr.headBranch} · @{pr.author}
                    </p>
                  </a>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : tab === 'actions' ? (
        data.workflowRuns.length === 0 ? (
          <EmptyState
            icon={<PlayCircle className="h-5 w-5" />}
            title="No workflow runs recorded yet"
            description="GitHub Actions runs appear here automatically via webhook events or repository sync."
          />
        ) : (
          <div className="space-y-2.5">
            {data.workflowRuns.map((run) => (
              <div
                key={run.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-[#262B38] bg-[#11141C] p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#F4F5F7]">{run.workflowName}</span>
                    <Badge variant={runBadgeVariant(run.conclusion, run.status)}>
                      {run.conclusion ?? run.status}
                    </Badge>
                    <span className="rounded bg-[#181C26] px-2 py-0.5 font-mono text-[11px] text-[#A1A7B5]">
                      {run.branch}
                    </span>
                  </div>
                  <p className="text-xs text-[#8B92A5]">
                    Triggered via {run.event} by @{run.actor || 'ci'}
                  </p>
                  {run.failureExcerpt ? (
                    <p className="font-mono text-xs text-[#FCA5A5]">{run.failureExcerpt}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {run.conclusion === 'failure' ? (
                    <Button variant="ai" size="sm" asChild>
                      <Link to={`/ai?runId=${run.id}`}>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>AI Diagnose</span>
                      </Link>
                    </Button>
                  ) : null}
                  {run.htmlUrl ? (
                    <Button variant="secondary" size="sm" asChild>
                      <a href={run.htmlUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Logs</span>
                      </a>
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )
      ) : data.deployments.length === 0 ? (
        <EmptyState
          icon={<Rocket className="h-5 w-5" />}
          title="No deployments recorded yet"
          description="Send a signed HMAC deployment webhook from your CD workflow to record releases."
        />
      ) : (
        <div className="space-y-2.5">
          {data.deployments.map((dep) => (
            <div
              key={dep.id}
              className="flex flex-col justify-between gap-2 rounded-lg border border-[#262B38] bg-[#11141C] p-4 sm:flex-row sm:items-center"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <Rocket className="h-4 w-4 text-[#10B981]" />
                <span className="text-sm font-semibold text-[#F4F5F7]">{dep.environment}</span>
                <Badge
                  variant={
                    dep.status === 'Succeeded'
                      ? 'success'
                      : dep.status === 'Failed'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {dep.status}
                </Badge>
                {dep.versionTag ? (
                  <span className="font-mono text-xs text-[#C4B5FD]">{dep.versionTag}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-3 font-mono text-xs text-[#8B92A5]">
                <span>{dep.commitSha.slice(0, 7)}</span>
                <span>by {dep.deployer}</span>
                <span>{new Date(dep.deployedAt).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
