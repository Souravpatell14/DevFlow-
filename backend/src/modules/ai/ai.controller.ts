import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { getDatabase } from '../../database/index.js';
import {
  aiConversations,
  aiMessages,
  aiUsageLogs,
  bugs,
  projects,
  tasks,
  workflowRuns,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { assertProjectRole } from '../projects/projectAccess.js';
import { buildSystemInstruction, getAiProvider, type AiAssistantMode } from './ai.service.js';

const uuidSchema = z.string().uuid('Invalid identifier format');

const chatRequestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  contextType: z.enum(['general', 'project', 'task', 'bug', 'workflow_run']).optional().default('general'),
  contextId: z.string().uuid().nullable().optional(),
  mode: z.enum(['chat', 'explain', 'debug', 'breakdown', 'ci_diagnose']).optional().default('chat'),
  prompt: z.string().trim().min(1, 'Prompt cannot be empty').max(12000),
  codeOrLogSnippet: z.string().trim().max(12000).optional().default(''),
  stream: z.boolean().optional().default(true),
});

const renameConversationSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(120),
});

function todayUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getDailyUsageCount(userId: string): Promise<number> {
  const db = getDatabase();
  const [row] = await db
    .select({ requestCount: aiUsageLogs.requestCount })
    .from(aiUsageLogs)
    .where(and(eq(aiUsageLogs.userId, userId), eq(aiUsageLogs.usageDate, todayUtcDateString())))
    .limit(1);

  return row?.requestCount ?? 0;
}

async function incrementDailyUsage(userId: string): Promise<number> {
  const db = getDatabase();
  const today = todayUtcDateString();
  const [updated] = await db
    .insert(aiUsageLogs)
    .values({
      userId,
      usageDate: today,
      requestCount: 1,
    })
    .onConflictDoUpdate({
      target: [aiUsageLogs.userId, aiUsageLogs.usageDate],
      set: { requestCount: sql`${aiUsageLogs.requestCount} + 1` },
    })
    .returning({ requestCount: aiUsageLogs.requestCount });

  return updated?.requestCount ?? 1;
}

async function resolveContextBlock(params: {
  userId: string;
  projectId: string | null;
  contextType: 'general' | 'project' | 'task' | 'bug' | 'workflow_run';
  contextId: string | null;
  snippet: string;
}): Promise<{ projectId: string | null; titleSuggestion: string; contextSummary: string; contextBlock: string }> {
  const db = getDatabase();
  let effectiveProjectId = params.projectId;
  const parts: string[] = [];
  let titleSuggestion = params.contextType === 'general' ? 'General Assistant' : 'Project Assistant';

  if (params.contextType === 'task' && params.contextId) {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, params.contextId)).limit(1);
    if (!task) throw new AppError('Task not found', 404, 'NOT_FOUND');
    effectiveProjectId = task.projectId;
    await assertProjectRole(task.projectId, params.userId, ['Owner', 'Admin', 'Member'], db);
    titleSuggestion = `${task.issueKey}: ${task.title}`.slice(0, 80);
    parts.push(
      `Task ${task.issueKey} (${task.status}, ${task.priority} priority): ${task.title}\nDescription:\n${task.description.slice(0, 2500)}`
    );
  } else if (params.contextType === 'bug' && params.contextId) {
    const [bug] = await db.select().from(bugs).where(eq(bugs.id, params.contextId)).limit(1);
    if (!bug) throw new AppError('Bug not found', 404, 'NOT_FOUND');
    effectiveProjectId = bug.projectId;
    await assertProjectRole(bug.projectId, params.userId, ['Owner', 'Admin', 'Member'], db);
    titleSuggestion = `${bug.issueKey}: ${bug.title}`.slice(0, 80);
    parts.push(
      `Bug ${bug.issueKey} (${bug.severity} severity, ${bug.status}): ${bug.title}\nEnvironment: ${bug.environment}\nExpected: ${bug.expectedBehavior}\nActual: ${bug.actualBehavior}\nSteps:\n${bug.stepsToReproduce.slice(0, 1500)}\nStack Trace:\n${bug.stackTrace.slice(0, 3500)}`
    );
  } else if (params.contextType === 'workflow_run' && params.contextId) {
    const [run] = await db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.id, params.contextId))
      .limit(1);
    if (!run) throw new AppError('Workflow run not found', 404, 'NOT_FOUND');
    effectiveProjectId = run.projectId;
    await assertProjectRole(run.projectId, params.userId, ['Owner', 'Admin', 'Member'], db);
    titleSuggestion = `CI: ${run.workflowName} (${run.branch})`.slice(0, 80);
    parts.push(
      `Workflow: ${run.workflowName} | Branch: ${run.branch} | Status: ${run.status} | Conclusion: ${run.conclusion ?? 'pending'}\nFailure Excerpt:\n${(run.failureExcerpt ?? '').slice(0, 3500)}`
    );
  } else if (effectiveProjectId) {
    await assertProjectRole(effectiveProjectId, params.userId, ['Owner', 'Admin', 'Member'], db);
  }

  if (effectiveProjectId) {
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, effectiveProjectId))
      .limit(1);
    if (project) {
      if (params.contextType === 'project') {
        titleSuggestion = `${project.key} — ${project.name}`.slice(0, 80);
      }
      parts.unshift(
        `Project ${project.key} (${project.name}, ${project.status})\nStack: ${project.techStack.join(', ') || 'Unspecified'}\nSummary: ${project.description.slice(0, 800)}`
      );
    }
  }

  if (params.snippet) {
    parts.push(`User Provided Code/Log Snippet:\n\`\`\`\n${params.snippet.slice(0, 4000)}\n\`\`\``);
  }

  const contextBlock = parts.join('\n\n');
  return {
    projectId: effectiveProjectId,
    titleSuggestion,
    contextSummary: contextBlock.slice(0, 360),
    contextBlock,
  };
}

export async function getAiStatus(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const provider = getAiProvider();
  const usedToday = await getDailyUsageCount(req.user.id);
  const limit = env.AI_DAILY_USER_QUOTA;

  res.status(200).json({
    configured: provider.isConfigured(),
    model: env.GEMINI_MODEL,
    dailyQuotaLimit: limit,
    usedToday,
    remainingToday: Math.max(0, limit - usedToday),
  });
}

export async function listAiConversations(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectIdFilter =
    typeof req.query.projectId === 'string' && req.query.projectId
      ? uuidSchema.parse(req.query.projectId)
      : null;

  const db = getDatabase();
  const rows = await db
    .select()
    .from(aiConversations)
    .where(
      projectIdFilter
        ? and(
            eq(aiConversations.userId, req.user.id),
            eq(aiConversations.projectId, projectIdFilter)
          )
        : eq(aiConversations.userId, req.user.id)
    )
    .orderBy(desc(aiConversations.updatedAt))
    .limit(50);

  res.status(200).json({
    conversations: rows.map((c) => ({
      id: c.id,
      projectId: c.projectId,
      contextType: c.contextType,
      contextId: c.contextId,
      title: c.title,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  });
}

export async function getAiConversationDetail(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const conversationId = uuidSchema.parse(req.params.conversationId);

  const db = getDatabase();
  const [conv] = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, req.user.id)))
    .limit(1);

  if (!conv) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  let projectRole: string | null = null;
  if (conv.projectId) {
    projectRole = await assertProjectRole(
      conv.projectId,
      req.user.id,
      ['Owner', 'Admin', 'Member', 'Viewer'],
      db
    );
  }

  const msgs = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conv.id))
    .orderBy(asc(aiMessages.createdAt));

  res.status(200).json({
    userProjectRole: projectRole,
    conversation: {
      id: conv.id,
      projectId: conv.projectId,
      contextType: conv.contextType,
      contextId: conv.contextId,
      title: conv.title,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
    },
    messages: msgs.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      model: m.model,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

export async function renameAiConversation(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const conversationId = uuidSchema.parse(req.params.conversationId);
  const parsed = renameConversationSchema.parse(req.body);

  const db = getDatabase();
  const [updated] = await db
    .update(aiConversations)
    .set({ title: parsed.title, updatedAt: new Date() })
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, req.user.id)))
    .returning();

  if (!updated) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({
    conversation: {
      id: updated.id,
      title: updated.title,
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}

export async function deleteAiConversation(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const conversationId = uuidSchema.parse(req.params.conversationId);

  const db = getDatabase();
  const [deleted] = await db
    .delete(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, req.user.id)))
    .returning({ id: aiConversations.id });

  if (!deleted) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({ ok: true });
}

export async function chatWithAi(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const input = chatRequestSchema.parse(req.body);
  const provider = getAiProvider();

  if (!provider.isConfigured()) {
    throw new AppError(
      'Gemini AI is not configured on the server. Set GEMINI_API_KEY in .env to enable AI features.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const usedToday = await getDailyUsageCount(req.user.id);
  if (usedToday >= env.AI_DAILY_USER_QUOTA) {
    throw new AppError(
      `Daily AI request limit (${env.AI_DAILY_USER_QUOTA}) reached. Try again tomorrow.`,
      429,
      'AI_QUOTA_EXCEEDED'
    );
  }

  const db = getDatabase();
  let conversationId = input.conversationId ?? null;
  let existingProjectId = input.projectId ?? null;
  let existingContextType = input.contextType;
  let existingContextId = input.contextId ?? null;

  if (conversationId) {
    const [existingConv] = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, req.user.id)))
      .limit(1);

    if (!existingConv) {
      throw new AppError('Conversation not found', 404, 'NOT_FOUND');
    }
    existingProjectId = existingConv.projectId;
    existingContextType = existingConv.contextType as typeof existingContextType;
    existingContextId = existingConv.contextId;
  }

  const resolvedCtx = await resolveContextBlock({
    userId: req.user.id,
    projectId: existingProjectId,
    contextType: existingContextType,
    contextId: existingContextId,
    snippet: input.codeOrLogSnippet,
  });

  if (!conversationId) {
    const derivedTitle =
      input.prompt.length > 52 ? `${input.prompt.slice(0, 49)}...` : input.prompt;
    const [newConv] = await db
      .insert(aiConversations)
      .values({
        projectId: resolvedCtx.projectId,
        userId: req.user.id,
        contextType: existingContextType,
        contextId: existingContextId,
        title: `${derivedTitle}`,
      })
      .returning();
    conversationId = newConv.id;
  } else {
    await db
      .update(aiConversations)
      .set({ updatedAt: new Date() })
      .where(eq(aiConversations.id, conversationId));
  }

  const priorMessages = await db
    .select({ role: aiMessages.role, content: aiMessages.content })
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId))
    .orderBy(asc(aiMessages.createdAt));

  const userDisplayPrompt = input.codeOrLogSnippet
    ? `${input.prompt}\n\n\`\`\`\n${input.codeOrLogSnippet}\n\`\`\``
    : input.prompt;

  await db.insert(aiMessages).values({
    conversationId,
    role: 'user',
    content: userDisplayPrompt,
    model: env.GEMINI_MODEL,
  });

  const systemInstruction = buildSystemInstruction(
    input.mode as AiAssistantMode,
    resolvedCtx.contextBlock
  );
  const history = priorMessages.slice(-12).map((m) => ({
    role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
    text: m.content,
  }));

  await incrementDailyUsage(req.user.id);

  if (!input.stream) {
    let fullText = '';
    for await (const delta of provider.streamGenerate({
      model: env.GEMINI_MODEL,
      systemInstruction,
      history,
      prompt: input.prompt,
    })) {
      fullText += delta;
    }

    const [assistantMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId,
        role: 'assistant',
        content: fullText,
        model: env.GEMINI_MODEL,
      })
      .returning();

    res.status(200).json({
      conversationId,
      contextSummary: resolvedCtx.contextSummary,
      message: {
        id: assistantMsg.id,
        role: assistantMsg.role,
        content: assistantMsg.content,
        model: assistantMsg.model,
        createdAt: assistantMsg.createdAt.toISOString(),
      },
    });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `event: meta\ndata: ${JSON.stringify({
      conversationId,
      model: env.GEMINI_MODEL,
      contextSummary: resolvedCtx.contextSummary,
    })}\n\n`
  );

  let fullReply = '';
  try {
    for await (const delta of provider.streamGenerate({
      model: env.GEMINI_MODEL,
      systemInstruction,
      history,
      prompt: input.prompt,
    })) {
      fullReply += delta;
      if (!res.writableEnded) {
        res.write(`event: delta\ndata: ${JSON.stringify({ delta })}\n\n`);
      }
    }

    const [savedMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId,
        role: 'assistant',
        content: fullReply || 'No response generated.',
        model: env.GEMINI_MODEL,
      })
      .returning();

    if (!res.writableEnded) {
      res.write(
        `event: done\ndata: ${JSON.stringify({
          conversationId,
          messageId: savedMsg.id,
          model: env.GEMINI_MODEL,
        })}\n\n`
      );
      res.end();
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'AI generation failed unexpectedly.';
    if (!res.writableEnded) {
      res.write(`event: error\ndata: ${JSON.stringify({ message })}\n\n`);
      res.end();
    }
  }
}
