import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import {
  chatWithAi,
  deleteAiConversation,
  getAiConversationDetail,
  getAiStatus,
  listAiConversations,
  renameAiConversation,
} from './ai.controller.js';

const aiRouter = Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: env.NODE_ENV === 'test' ? 500 : 30,
  keyPrefix: 'ai-chat',
});

aiRouter.use(requireAuth);
aiRouter.get('/status', getAiStatus);
aiRouter.get('/conversations', listAiConversations);
aiRouter.get('/conversations/:conversationId', getAiConversationDetail);
aiRouter.patch('/conversations/:conversationId', requireCsrfOrigin, renameAiConversation);
aiRouter.delete('/conversations/:conversationId', requireCsrfOrigin, deleteAiConversation);
aiRouter.post('/chat', requireCsrfOrigin, aiRateLimiter, chatWithAi);

export { aiRouter };
