import { Router } from 'express';
import { paymentsController } from './payments.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { createOrderSchema, verifyPaymentSchema } from './payments.schema.js';

export const paymentsRouter = Router();

paymentsRouter.post(
  '/order',
  authenticate,
  authorize('student'),
  validate(createOrderSchema),
  paymentsController.createOrder.bind(paymentsController)
);

paymentsRouter.post(
  '/verify',
  authenticate,
  authorize('student'),
  validate(verifyPaymentSchema),
  paymentsController.verifyPayment.bind(paymentsController)
);

paymentsRouter.get(
  '/mine',
  authenticate,
  paymentsController.listMine.bind(paymentsController)
);

export const webhooksRouter = Router();
webhooksRouter.post('/razorpay', paymentsController.webhookRazorpay.bind(paymentsController));

export default paymentsRouter;
