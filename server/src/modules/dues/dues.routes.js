import { Router } from 'express';
import { duesController } from './dues.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import {
  createDueSchema,
  dueIdParamsSchema,
  disputeDueSchema,
  respondDisputeSchema,
} from './dues.schema.js';

export const duesRouter = Router();

duesRouter.get('/mine', authenticate, duesController.listMine.bind(duesController));

duesRouter.post(
  '/',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(createDueSchema),
  duesController.levyDue.bind(duesController)
);

duesRouter.post(
  '/:id/dispute',
  authenticate,
  authorize('student'),
  validate(disputeDueSchema),
  duesController.dispute.bind(duesController)
);

duesRouter.post(
  '/:id/waive',
  authenticate,
  authorize('admin:*'),
  validate(dueIdParamsSchema),
  duesController.waive.bind(duesController)
);

duesRouter.post(
  '/:id/dispute/respond',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(respondDisputeSchema),
  duesController.respondDispute.bind(duesController)
);

export default duesRouter;
