import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { deleteMilestone, updateMilestone } from './milestones.controller.js';

const milestonesRouter = Router();

milestonesRouter.use(requireAuth);

milestonesRouter.patch('/:milestoneId', requireCsrfOrigin, updateMilestone);
milestonesRouter.delete('/:milestoneId', requireCsrfOrigin, deleteMilestone);

export { milestonesRouter };
