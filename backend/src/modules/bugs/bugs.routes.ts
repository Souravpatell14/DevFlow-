import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { addBugComment, deleteBug, getBugDetail, updateBug } from './bugs.controller.js';

const bugsRouter = Router();

bugsRouter.use(requireAuth);
bugsRouter.get('/:bugId', getBugDetail);
bugsRouter.patch('/:bugId', requireCsrfOrigin, updateBug);
bugsRouter.delete('/:bugId', requireCsrfOrigin, deleteBug);
bugsRouter.post('/:bugId/comments', requireCsrfOrigin, addBugComment);

export { bugsRouter };
