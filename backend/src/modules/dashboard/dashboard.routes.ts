import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { getDashboardSummary } from './dashboard.controller.js';

const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, getDashboardSummary);

export { dashboardRouter };
