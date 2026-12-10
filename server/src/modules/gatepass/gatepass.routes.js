import { Router } from 'express';
import { gatepassController } from './gatepass.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import {
  createGatepassSchema,
  gatepassIdSchema,
  decisionSchema,
  extensionRequestSchema,
  extensionDecisionSchema,
  updateGatepassRuleSchema,
  updateWardenAlertPrefsSchema,
} from './gatepass.schema.js';

export const gatepassRouter = Router();

gatepassRouter.post(
  '/',
  authenticate,
  authorize('student'),
  validate(createGatepassSchema),
  gatepassController.create.bind(gatepassController)
);

gatepassRouter.get(
  '/mine',
  authenticate,
  gatepassController.listMine.bind(gatepassController)
);

gatepassRouter.get(
  '/queue',
  authenticate,
  authorize('warden', 'super_admin'),
  gatepassController.getQueue.bind(gatepassController)
);

gatepassRouter.get(
  '/:id/qr',
  authenticate,
  validate(gatepassIdSchema),
  gatepassController.getQr.bind(gatepassController)
);

gatepassRouter.post(
  '/:id/cancel',
  authenticate,
  authorize('student'),
  validate(gatepassIdSchema),
  gatepassController.cancel.bind(gatepassController)
);

gatepassRouter.post(
  '/:id/decision',
  authenticate,
  authorize('gatepass:approve'),
  validate(decisionSchema),
  gatepassController.decide.bind(gatepassController)
);

gatepassRouter.post(
  '/:id/extension',
  authenticate,
  authorize('student'),
  validate(extensionRequestSchema),
  gatepassController.requestExtension.bind(gatepassController)
);

gatepassRouter.post(
  '/:id/extension/decision',
  authenticate,
  authorize('gatepass:approve'),
  validate(extensionDecisionSchema),
  gatepassController.decideExtension.bind(gatepassController)
);

export const gatepassRulesRouter = Router();
gatepassRulesRouter.get('/', authenticate, gatepassController.getRules.bind(gatepassController));
gatepassRulesRouter.put(
  '/',
  authenticate,
  authorize('admin:*'),
  validate(updateGatepassRuleSchema),
  gatepassController.updateRule.bind(gatepassController)
);

export const wardenAlertPrefsRouter = Router();
wardenAlertPrefsRouter.put(
  '/alert-prefs',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(updateWardenAlertPrefsSchema),
  gatepassController.updateWardenAlertPrefs.bind(gatepassController)
);

export default gatepassRouter;
