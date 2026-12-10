import { paymentsService } from './payments.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class PaymentsController {
  async createOrder(req, res, next) {
    try {
      const data = await paymentsService.createOrder({
        student: req.user,
        bookingId: req.body.bookingId,
        dueId: req.body.dueId,
        idempotencyKey: req.body.idempotencyKey,
      });
      if (data.deduplicated) {
        return sendSuccess(res, data, 'Existing payment order returned (idempotent)');
      }
      return sendCreated(res, data, 'Razorpay payment order created');
    } catch (error) {
      next(error);
    }
  }

  async verifyPayment(req, res, next) {
    try {
      const data = await paymentsService.verifyCheckout({
        student: req.user,
        ...req.body,
      });
      return sendSuccess(res, data, 'Payment verified and captured');
    } catch (error) {
      next(error);
    }
  }

  async listMine(req, res, next) {
    try {
      const data = await paymentsService.getMyPayments(req.user.id);
      return sendSuccess(res, data, 'Payments retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async webhookRazorpay(req, res, next) {
    try {
      const data = await paymentsService.handleWebhook({
        rawBody: req.rawBody || req.body,
        signatureHeader: req.headers['x-razorpay-signature'],
      });
      return sendSuccess(res, data, 'Webhook processed');
    } catch (error) {
      next(error);
    }
  }
}

export const paymentsController = new PaymentsController();
export { PaymentsController };
