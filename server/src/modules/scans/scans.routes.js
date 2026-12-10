import { Router } from 'express';
import { scansController } from './scans.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { scanSyncRateLimiter } from '../../middleware/rateLimit.js';
import { scanSyncSchema, manualEntrySchema, lookupParamsSchema } from './scans.schema.js';

export const guardRouter = Router();

guardRouter.post(
  '/scan',
  authenticate,
  authorize('scans:write'),
  scanSyncRateLimiter,
  validate(scanSyncSchema),
  scansController.syncScans.bind(scansController)
);

guardRouter.get(
  '/lookup/:rollNumber',
  authenticate,
  authorize('guard', 'warden', 'super_admin'),
  validate(lookupParamsSchema),
  scansController.lookup.bind(scansController)
);

guardRouter.post(
  '/manual-entry',
  authenticate,
  authorize('scans:write'),
  validate(manualEntrySchema),
  scansController.manualEntry.bind(scansController)
);

guardRouter.get(
  '/sync-status',
  authenticate,
  authorize('guard', 'warden', 'super_admin'),
  scansController.syncStatus.bind(scansController)
);

export default guardRouter;
