import { Router } from 'express';
import { messagingController } from './messaging.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import {
  createConversationSchema,
  conversationIdSchema,
  sendMessageSchema,
} from './messaging.schema.js';

export const conversationsRouter = Router();

conversationsRouter.get(
  '/',
  authenticate,
  authorize('student', 'warden', 'super_admin'),
  messagingController.listConversations.bind(messagingController)
);

conversationsRouter.post(
  '/',
  authenticate,
  authorize('student', 'warden', 'super_admin'),
  validate(createConversationSchema),
  messagingController.createConversation.bind(messagingController)
);

conversationsRouter.get(
  '/:id/messages',
  authenticate,
  authorize('student', 'warden', 'super_admin'),
  validate(conversationIdSchema),
  messagingController.getMessages.bind(messagingController)
);

conversationsRouter.post(
  '/:id/messages',
  authenticate,
  authorize('student', 'warden', 'super_admin'),
  validate(sendMessageSchema),
  messagingController.sendMessage.bind(messagingController)
);

export default conversationsRouter;
