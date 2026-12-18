import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { streamEvents } from './events.controller.js';

const eventsRouter = Router();

eventsRouter.use(requireAuth);
eventsRouter.get('/stream', streamEvents);

export { eventsRouter };
