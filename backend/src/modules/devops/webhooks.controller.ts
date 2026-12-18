import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  deployments,
  notifications,
  projectMembers,
  projects,
  webhookDeliveries,
  workflowRuns,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { sseHub } from '../events/sseHub.js';
import { recordActivity } from '../projects/projectAccess.js';
import { decryptSecret, verifyGithubHmacSignature } from './cryptoSecrets.js';
import { linkTextToProjectIssues } from './devops.controller.js';

const uuidSchema = z.string().uuid('Invalid project ID');

const deployWebhookSchema = z.object({
  environment: z.string().trim().min(1).max(60),
  commitSha: z.string().trim().min(4).max(64),
  versionTag: z.string().trim().max(64).optional().nullable(),
  status: z.enum(['Succeeded', 'Failed', 'In Progress', 'Rolled Back']),
  deployer: z.string().trim().max(80).optional().default('github-actions'),
});

async function getProjectWithWebhookSecret(projectId: string) {
  const db = getDatabase();
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }
  if (!project.webhookSecretEnc) {
    throw new AppError('Webhook secret is not configured for this project', 401, 'WEBHOOK_UNCONFIGURED');
  }
  return {
    project,
    secret: decryptSecret(project.webhookSecretEnc),
  };
}

export async function handleGithubWebhook(req: Request, res: Response): Promise<void> {
  const projectId = uuidSchema.parse(req.params.projectId);
  const { project, secret } = await getProjectWithWebhookSecret(projectId);

  const signature = req.header('X-Hub-Signature-256');
  if (!verifyGithubHmacSignature(req.rawBody, secret, signature)) {
    throw new AppError('Invalid webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const deliveryId = req.header('X-GitHub-Delivery')?.trim();
  const eventType = req.header('X-GitHub-Event')?.trim() || 'ping';
  if (!deliveryId) {
    throw new AppError('Missing X-GitHub-Delivery header', 400, 'MISSING_DELIVERY_ID');
  }

  const db = getDatabase();
  const existingDelivery = await db
    .select({ deliveryId: webhookDeliveries.deliveryId })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.deliveryId, deliveryId))
    .limit(1);

  if (existingDelivery.length > 0) {
    res.status(200).json({ ok: true, duplicate: true });
    return;
  }

  await db.insert(webhookDeliveries).values({
    deliveryId,
    projectId: project.id,
    eventType,
  });

  const payload = (req.body ?? {}) as Record<string, unknown>;
  let linksCreated = 0;

  if (eventType === 'push' && Array.isArray(payload.commits)) {
    for (const rawCommit of payload.commits as Array<Record<string, unknown>>) {
      const id = String(rawCommit.id ?? '');
      const message = String(rawCommit.message ?? '');
      const url = String(rawCommit.url ?? '');
      const authorObj = rawCommit.author as Record<string, unknown> | undefined;
      const author = String(authorObj?.name ?? authorObj?.username ?? 'git');

      linksCreated += await linkTextToProjectIssues(db, {
        projectId: project.id,
        text: message,
        linkType: 'commit',
        externalRef: id.slice(0, 7),
        title: message.split('\n')[0] ?? 'Commit',
        url,
        author,
      });
    }
  } else if (eventType === 'pull_request' && payload.pull_request) {
    const pr = payload.pull_request as Record<string, unknown>;
    const number = String(pr.number ?? '');
    const title = String(pr.title ?? '');
    const body = String(pr.body ?? '');
    const url = String(pr.html_url ?? '');
    const userObj = pr.user as Record<string, unknown> | undefined;
    const author = String(userObj?.login ?? 'github');

    linksCreated += await linkTextToProjectIssues(db, {
      projectId: project.id,
      text: `${title}\n${body}`,
      linkType: 'pr',
      externalRef: `#${number}`,
      title,
      url,
      author,
    });
  } else if (eventType === 'workflow_run' && payload.workflow_run) {
    const run = payload.workflow_run as Record<string, unknown>;
    const githubRunId = String(run.id ?? deliveryId);
    const workflowName = String(run.name ?? 'CI Workflow');
    const branch = String(run.head_branch ?? 'main');
    const event = String(run.event ?? 'push');
    const status = String(run.status ?? 'completed');
    const conclusion = run.conclusion ? String(run.conclusion) : null;
    const htmlUrl = String(run.html_url ?? '');
    const actorObj = run.actor as Record<string, unknown> | undefined;
    const actor = String(actorObj?.login ?? 'github-actions');
    const failureExcerpt =
      conclusion === 'failure'
        ? `Workflow "${workflowName}" failed on branch "${branch}". Inspect job logs on GitHub.`
        : null;

    await db
      .insert(workflowRuns)
      .values({
        projectId: project.id,
        githubRunId,
        workflowName,
        branch,
        event,
        status,
        conclusion,
        actor,
        htmlUrl,
        failureExcerpt,
        startedAt: run.run_started_at ? new Date(String(run.run_started_at)) : new Date(),
        completedAt: status === 'completed' ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [workflowRuns.projectId, workflowRuns.githubRunId],
        set: {
          status,
          conclusion,
          failureExcerpt,
          completedAt: status === 'completed' ? new Date() : null,
        },
      });

    if (conclusion === 'failure') {
      const members = await db
        .select({ userId: projectMembers.userId })
        .from(projectMembers)
        .where(eq(projectMembers.projectId, project.id));

      for (const m of members) {
        await db.insert(notifications).values({
          userId: m.userId,
          projectId: project.id,
          type: 'ci_failed',
          title: `CI failed: ${workflowName} (${branch}) in ${project.key}`,
          linkPath: `/projects/${project.id}/devops`,
        });
      }
      sseHub.publishToUsers(
        members.map((m) => m.userId),
        { type: 'notification_created', projectId: project.id }
      );
    }
  }

  sseHub.publishToProject(project.id, {
    type: 'task_changed',
    projectId: project.id,
    data: { eventType },
  });

  res.status(200).json({ ok: true, eventType, linksCreated });
}

export async function handleDeployWebhook(req: Request, res: Response): Promise<void> {
  const projectId = uuidSchema.parse(req.params.projectId);
  const { project, secret } = await getProjectWithWebhookSecret(projectId);

  const signature =
    req.header('X-Hub-Signature-256') ??
    req.header('X-DevFlow-Signature') ??
    req.header('X-BuildFlow-Signature');
  if (!verifyGithubHmacSignature(req.rawBody, secret, signature)) {
    throw new AppError('Invalid deployment webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const parsed = deployWebhookSchema.parse(req.body);
  const db = getDatabase();

  const [created] = await db
    .insert(deployments)
    .values({
      projectId: project.id,
      environment: parsed.environment,
      commitSha: parsed.commitSha,
      versionTag: parsed.versionTag ?? null,
      status: parsed.status,
      deployer: parsed.deployer,
    })
    .returning();

  await recordActivity(db, {
    projectId: project.id,
    actorId: project.ownerId,
    actionType: 'deployment_recorded',
    entityType: 'project',
    entityId: project.id,
    metadataJson: {
      environment: created.environment,
      status: created.status,
      commitSha: created.commitSha,
    },
  });

  sseHub.publishToProject(project.id, {
    type: 'task_changed',
    projectId: project.id,
    data: { deploymentId: created.id },
  });

  res.status(201).json({
    ok: true,
    deployment: {
      id: created.id,
      environment: created.environment,
      status: created.status,
      commitSha: created.commitSha,
      deployedAt: created.deployedAt.toISOString(),
    },
  });
}
