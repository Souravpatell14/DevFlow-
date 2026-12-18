import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { acceptInvite, previewInvite, revokeInvite } from './invites.controller.js';

const invitesRouter = Router();

invitesRouter.get('/:token', previewInvite);
invitesRouter.post('/:token/accept', requireAuth, requireCsrfOrigin, acceptInvite);
invitesRouter.delete('/id/:inviteId', requireAuth, requireCsrfOrigin, revokeInvite);

export { invitesRouter };
