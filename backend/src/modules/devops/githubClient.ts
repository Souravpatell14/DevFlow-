export interface GithubRepoSummary {
  fullName: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  description: string | null;
}

export interface GithubCommitItem {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  url: string;
  committedAt: string;
}

export interface GithubPullRequestItem {
  number: number;
  title: string;
  state: string;
  merged: boolean;
  author: string;
  headBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

export interface GithubWorkflowRunItem {
  githubRunId: string;
  workflowName: string;
  branch: string;
  event: string;
  status: string;
  conclusion: string | null;
  actor: string;
  htmlUrl: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface GithubClient {
  getRepoSummary(repo: string, token?: string): Promise<GithubRepoSummary>;
  listCommits(repo: string, token?: string): Promise<GithubCommitItem[]>;
  listPullRequests(repo: string, token?: string): Promise<GithubPullRequestItem[]>;
  listWorkflowRuns(repo: string, token?: string): Promise<GithubWorkflowRunItem[]>;
}

async function githubFetchJson<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DevFlow/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${res.statusText}`);
  }
  return (await res.json()) as T;
}

class RestGithubClient implements GithubClient {
  async getRepoSummary(repo: string, token?: string): Promise<GithubRepoSummary> {
    const data = await githubFetchJson<{
      full_name: string;
      private: boolean;
      default_branch: string;
      html_url: string;
      description: string | null;
    }>(`/repos/${repo}`, token);
    return {
      fullName: data.full_name,
      private: data.private,
      defaultBranch: data.default_branch,
      htmlUrl: data.html_url,
      description: data.description,
    };
  }

  async listCommits(repo: string, token?: string): Promise<GithubCommitItem[]> {
    const rows = await githubFetchJson<
      Array<{
        sha: string;
        html_url: string;
        commit: {
          message: string;
          author: { name: string; date: string };
        };
      }>
    >(`/repos/${repo}/commits?per_page=15`, token);

    return rows.map((r) => ({
      sha: r.sha,
      shortSha: r.sha.slice(0, 7),
      message: r.commit.message.split('\n')[0] ?? '',
      author: r.commit.author.name,
      url: r.html_url,
      committedAt: r.commit.author.date,
    }));
  }

  async listPullRequests(repo: string, token?: string): Promise<GithubPullRequestItem[]> {
    const rows = await githubFetchJson<
      Array<{
        number: number;
        title: string;
        state: string;
        merged_at: string | null;
        html_url: string;
        updated_at: string;
        user: { login: string } | null;
        head: { ref: string };
      }>
    >(`/repos/${repo}/pulls?state=all&per_page=15`, token);

    return rows.map((pr) => ({
      number: pr.number,
      title: pr.title,
      state: pr.state,
      merged: Boolean(pr.merged_at),
      author: pr.user?.login ?? 'unknown',
      headBranch: pr.head.ref,
      htmlUrl: pr.html_url,
      updatedAt: pr.updated_at,
    }));
  }

  async listWorkflowRuns(repo: string, token?: string): Promise<GithubWorkflowRunItem[]> {
    const data = await githubFetchJson<{
      workflow_runs: Array<{
        id: number;
        name: string;
        head_branch: string;
        event: string;
        status: string;
        conclusion: string | null;
        html_url: string;
        run_started_at: string | null;
        updated_at: string;
        actor: { login: string } | null;
      }>;
    }>(`/repos/${repo}/actions/runs?per_page=15`, token);

    return (data.workflow_runs ?? []).map((run) => ({
      githubRunId: String(run.id),
      workflowName: run.name,
      branch: run.head_branch,
      event: run.event,
      status: run.status,
      conclusion: run.conclusion,
      actor: run.actor?.login ?? 'github-actions',
      htmlUrl: run.html_url,
      startedAt: run.run_started_at,
      completedAt: run.status === 'completed' ? run.updated_at : null,
    }));
  }
}

const defaultClient = new RestGithubClient();
let overrideClient: GithubClient | null = null;

export function setGithubClientForTesting(client: GithubClient | null): void {
  overrideClient = client;
}

export function getGithubClient(): GithubClient {
  return overrideClient ?? defaultClient;
}
