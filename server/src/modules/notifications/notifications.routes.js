import { Router } from 'express';
import { notificationsController } from './notifications.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { updatePreferencesSchema, notificationIdSchema } from './notifications.schema.js';

const router = Router();

router.get('/', authenticate, notificationsController.list.bind(notificationsController));

router.post(
  '/:id/read',
  authenticate,
  validate(notificationIdSchema),
  notificationsController.markRead.bind(notificationsController)
);

router.get(
  '/preferences',
  authenticate,
  notificationsController.getPreferences.bind(notificationsController)
);

router.put(
  '/preferences',
  authenticate,
  validate(updatePreferencesSchema),
  notificationsController.updatePreferences.bind(notificationsController)
);

export default router;
