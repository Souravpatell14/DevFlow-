import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.controller.js';

const notificationsRouter = Router();

notificationsRouter.use(requireAuth);
notificationsRouter.get('/', listNotifications);
notificationsRouter.post('/read-all', requireCsrfOrigin, markAllNotificationsRead);
notificationsRouter.patch('/:notificationId/read', requireCsrfOrigin, markNotificationRead);

export { notificationsRouter };
