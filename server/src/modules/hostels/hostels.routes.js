import { Router } from 'express';
import { hostelsController } from './hostels.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { bedAvailabilityQuerySchema } from './hostels.schema.js';

export const hostelsRouter = Router();
hostelsRouter.get('/', hostelsController.listHostels.bind(hostelsController));

export const bedsRouter = Router();
bedsRouter.get(
  '/availability',
  authenticate,
  validate(bedAvailabilityQuerySchema),
  hostelsController.getBedsAvailability.bind(hostelsController)
);

export default hostelsRouter;
