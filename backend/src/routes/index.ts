import { Router } from 'express';
import { aiRouter } from '../modules/ai/ai.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import { bugsRouter } from '../modules/bugs/bugs.routes.js';
import { dashboardRouter } from '../modules/dashboard/dashboard.routes.js';
import { webhooksRouter } from '../modules/devops/webhooks.routes.js';
import { eventsRouter } from '../modules/events/events.routes.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { invitesRouter } from '../modules/invites/invites.routes.js';
import { milestonesRouter } from '../modules/milestones/milestones.routes.js';
import { notificationsRouter } from '../modules/notifications/notifications.routes.js';
import { projectsRouter } from '../modules/projects/projects.routes.js';
import { subtasksRouter, tasksRouter } from '../modules/tasks/tasks.routes.js';

const apiV1Router = Router();

apiV1Router.use('/health', healthRouter);
apiV1Router.use('/auth', authRouter);
apiV1Router.use('/dashboard', dashboardRouter);
apiV1Router.use('/projects', projectsRouter);
apiV1Router.use('/milestones', milestonesRouter);
apiV1Router.use('/tasks', tasksRouter);
apiV1Router.use('/subtasks', subtasksRouter);
apiV1Router.use('/bugs', bugsRouter);
apiV1Router.use('/notifications', notificationsRouter);
apiV1Router.use('/invites', invitesRouter);
apiV1Router.use('/events', eventsRouter);
apiV1Router.use('/ai', aiRouter);
apiV1Router.use('/webhooks', webhooksRouter);

export { apiV1Router };
