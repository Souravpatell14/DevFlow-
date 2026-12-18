import { Router } from 'express';
import { handleDeployWebhook, handleGithubWebhook } from './webhooks.controller.js';

const webhooksRouter = Router();

webhooksRouter.post('/github/:projectId', handleGithubWebhook);
webhooksRouter.post('/deploy/:projectId', handleDeployWebhook);

export { webhooksRouter };
