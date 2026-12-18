import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  bugs,
  deployments,
  issueGithubLinks,
  projects,
  tasks,
  workflowRuns,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { assertProjectRole, recordActivity, type DbExecutor } from '../projects/projectAccess.js';
import { decryptSecret, encryptSecret } from './cryptoSecrets.js';
import {
  getGithubClient,
  type GithubCommitItem,
  type GithubPullRequestItem,
  type GithubRepoSummary,
} from './githubClient.js';

const uuidSchema = z.string().uuid('Invalid project ID');
const repoSlugRegex = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

const connectGithubSchema = z.object({
  githubRepo: z
    .string()
    .trim()
    .regex(repoSlugRegex, 'Repository must follow owner/repo format'),
  githubToken: z.string().trim().max(400).optional(),
  webhookSecret: z.string().trim().min(16).max(200).optional(),
});

export function extractIssueKeys(text: string): string[] {
  const matches = text.match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) ?? [];
  return [...new Set(matches)];
}

export async function linkTextToProjectIssues(
  executor: DbExecutor,
  params: {
    projectId: string;
    text: string;
    linkType: 'commit' | 'pr';
    externalRef: string;
    title: string;
    url: string;
    author: string;
  }
): Promise<number> {
  const keys = extractIssueKeys(params.text);
  if (keys.length === 0) return 0;

  const [projectTasks, projectBugs] = await Promise.all([
    executor
      .select({ id: tasks.id, issueKey: tasks.issueKey })
      .from(tasks)
      .where(eq(tasks.projectId, params.projectId)),
    executor
      .select({ id: bugs.id, issueKey: bugs.issueKey })
      .from(bugs)
      .where(eq(bugs.projectId, params.projectId)),
  ]);

  const taskMap = new Map(projectTasks.map((t) => [t.issueKey, t.id]));
  const bugMap = new Map(projectBugs.map((b) => [b.issueKey, b.id]));
  let linkedCount = 0;

  for (const key of keys) {
    const taskId = taskMap.get(key);
    const bugId = bugMap.get(key);
    const entityType = taskId ? 'task' : bugId ? 'bug' : null;
    const entityId = taskId ?? bugId ?? null;
    if (!entityType || !entityId) continue;

    const existing = await executor
      .select({ id: issueGithubLinks.id })
      .from(issueGithubLinks)
      .where(
        and(
          eq(issueGithubLinks.entityType, entityType),
          eq(issueGithubLinks.entityId, entityId),
          eq(issueGithubLinks.externalRef, params.externalRef)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      await executor.insert(issueGithubLinks).values({
        projectId: params.projectId,
        entityType,
        entityId,
        linkType: params.linkType,
        externalRef: params.externalRef,
        title: params.title.slice(0, 180),
        url: params.url,
        author: params.author,
      });
      linkedCount++;
    }
  }

  return linkedCount;
}

export async function connectProjectGithub(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin']);

  const parsed = connectGithubSchema.parse(req.body);
  const client = getGithubClient();

  let repoSummary: GithubRepoSummary | null = null;
  if (parsed.githubToken) {
    try {
      repoSummary = await client.getRepoSummary(parsed.githubRepo, parsed.githubToken);
    } catch (err) {
      throw new AppError(
        err instanceof Error ? `GitHub verification failed: ${err.message}` : 'GitHub verification failed',
        400,
        'GITHUB_VERIFICATION_FAILED'
      );
    }
  }

  const plainWebhookSecret = parsed.webhookSecret ?? crypto.randomBytes(24).toString('hex');
  const db = getDatabase();

  await db.transaction(async (tx) => {
    await tx
      .update(projects)
      .set({
        githubRepo: parsed.githubRepo,
        ...(parsed.githubToken !== undefined
          ? { githubTokenEnc: parsed.githubToken ? encryptSecret(parsed.githubToken) : null }
          : {}),
        webhookSecretEnc: encryptSecret(plainWebhookSecret),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId));

    await recordActivity(tx, {
      projectId,
      actorId: req.user!.id,
      actionType: 'github_connected',
      entityType: 'project',
      entityId: projectId,
      metadataJson: { githubRepo: parsed.githubRepo },
    });
  });

  res.status(200).json({
    connected: true,
    githubRepo: parsed.githubRepo,
    repoSummary,
    webhookPath: `/api/v1/webhooks/github/${projectId}`,
    deployWebhookPath: `/api/v1/webhooks/deploy/${projectId}`,
    webhookSecret: plainWebhookSecret,
  });
}

export async function disconnectProjectGithub(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin']);

  const db = getDatabase();
  await db.transaction(async (tx) => {
    await tx
      .update(projects)
      .set({
        githubRepo: null,
        githubTokenEnc: null,
        webhookSecretEnc: null,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId));

    await recordActivity(tx, {
      projectId,
      actorId: req.user!.id,
      actionType: 'github_disconnected',
      entityType: 'project',
      entityId: projectId,
    });
  });

  res.status(200).json({ ok: true });
}

export async function getProjectDevopsOverview(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  const role = await assertProjectRole(projectId, req.user.id, [
    'Owner',
    'Admin',
    'Member',
    'Viewer',
  ]);

  const db = getDatabase();
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) throw new AppError('Project not found', 404, 'NOT_FOUND');

  let repoSummary: GithubRepoSummary | null = null;
  let commits: GithubCommitItem[] = [];
  let pullRequests: GithubPullRequestItem[] = [];
  let githubSyncError: string | null = null;

  if (project.githubRepo) {
    const token = project.githubTokenEnc ? decryptSecret(project.githubTokenEnc) : undefined;
    const client = getGithubClient();
    try {
      const [summary, commitList, prList, runList] = await Promise.all([
        client.getRepoSummary(project.githubRepo, token),
        client.listCommits(project.githubRepo, token),
        client.listPullRequests(project.githubRepo, token),
        client.listWorkflowRuns(project.githubRepo, token),
      ]);
      repoSummary = summary;
      commits = commitList;
      pullRequests = prList;

      for (const run of runList) {
        await db
          .insert(workflowRuns)
          .values({
            projectId,
            githubRunId: run.githubRunId,
            workflowName: run.workflowName,
            branch: run.branch,
            event: run.event,
            status: run.status,
            conclusion: run.conclusion,
            actor: run.actor,
            htmlUrl: run.htmlUrl,
            startedAt: run.startedAt ? new Date(run.startedAt) : null,
            completedAt: run.completedAt ? new Date(run.completedAt) : null,
          })
          .onConflictDoUpdate({
            target: [workflowRuns.projectId, workflowRuns.githubRunId],
            set: {
              status: run.status,
              conclusion: run.conclusion,
              completedAt: run.completedAt ? new Date(run.completedAt) : null,
            },
          });
      }

      for (const c of commitList) {
        await linkTextToProjectIssues(db, {
          projectId,
          text: c.message,
          linkType: 'commit',
          externalRef: c.shortSha,
          title: c.message,
          url: c.url,
          author: c.author,
        });
      }
      for (const pr of prList) {
        await linkTextToProjectIssues(db, {
          projectId,
          text: pr.title,
          linkType: 'pr',
          externalRef: `#${pr.number}`,
          title: pr.title,
          url: pr.htmlUrl,
          author: pr.author,
        });
      }
    } catch (err) {
      githubSyncError =
        err instanceof Error ? err.message : 'Unable to reach GitHub REST API.';
    }
  }

  const [savedRuns, savedDeployments, savedLinks] = await Promise.all([
    db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.projectId, projectId))
      .orderBy(desc(workflowRuns.startedAt))
      .limit(20),
    db
      .select()
      .from(deployments)
      .where(eq(deployments.projectId, projectId))
      .orderBy(desc(deployments.deployedAt))
      .limit(20),
    db
      .select()
      .from(issueGithubLinks)
      .where(eq(issueGithubLinks.projectId, projectId))
      .orderBy(desc(issueGithubLinks.createdAt))
      .limit(25),
  ]);

  res.status(200).json({
    userRole: role,
    githubRepo: project.githubRepo,
    hasPat: Boolean(project.githubTokenEnc),
    hasWebhookSecret: Boolean(project.webhookSecretEnc),
    webhookPath: `/api/v1/webhooks/github/${project.id}`,
    deployWebhookPath: `/api/v1/webhooks/deploy/${project.id}`,
    githubSyncError,
    repoSummary,
    commits,
    pullRequests,
    workflowRuns: savedRuns.map((r) => ({
      id: r.id,
      githubRunId: r.githubRunId,
      workflowName: r.workflowName,
      branch: r.branch,
      event: r.event,
      status: r.status,
      conclusion: r.conclusion,
      actor: r.actor,
      htmlUrl: r.htmlUrl,
      failureExcerpt: r.failureExcerpt,
      startedAt: r.startedAt ? r.startedAt.toISOString() : null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
    deployments: savedDeployments.map((d) => ({
      id: d.id,
      environment: d.environment,
      commitSha: d.commitSha,
      versionTag: d.versionTag,
      status: d.status,
      deployer: d.deployer,
      deployedAt: d.deployedAt.toISOString(),
    })),
    links: savedLinks.map((l) => ({
      id: l.id,
      entityType: l.entityType,
      entityId: l.entityId,
      linkType: l.linkType,
      externalRef: l.externalRef,
      title: l.title,
      url: l.url,
      author: l.author,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}
