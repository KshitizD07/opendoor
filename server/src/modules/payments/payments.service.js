import crypto from 'node:crypto';
import env from '../../config/env.js';
import { paymentsRepository } from './payments.repository.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { emitPaymentStatus, emitNotificationNew, emitBedLock } from '../../sockets/events.js';
import AppError from '../../utils/AppError.js';

function timingSafeHexCompare(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

class PaymentsService {
  async createOrder({ student, bookingId, dueId, idempotencyKey }) {
    const { deduplicated, payment } = await paymentsRepository.createOrderAtomic({
      student,
      bookingId: bookingId || null,
      dueId: dueId || null,
      idempotencyKey,
    });

    return {
      deduplicated,
      payment,
      razorpayOrder: {
        id: payment.razorpayOrderId,
        amount: payment.amountPaise,
        currency: payment.currency,
        keyId: env.RAZORPAY_KEY_ID,
      },
    };
  }

  async verifyCheckout({ student, razorpayOrderId, razorpayPaymentId, razorpaySignature, method }) {
    const expectedSig = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (!timingSafeHexCompare(expectedSig, razorpaySignature)) {
      throw new AppError('Invalid Razorpay payment signature', 400);
    }

    const orderPayment = await paymentsRepository.findByOrderId(razorpayOrderId);
    if (!orderPayment) throw new AppError('Payment order not found', 404);
    if (orderPayment.studentId !== student.id) throw new AppError('Forbidden', 403);

    const { idempotent, payment, bookingTransition } = await paymentsRepository.capturePaymentAtomic({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      method: method || 'upi',
      actorLabel: student.fullName,
      actorId: student.id,
    });

    if (!idempotent) {
      await this._emitCaptureEffects({ payment, bookingTransition });
    }

    return { idempotent, payment };
  }

  async handleWebhook({ rawBody, signatureHeader }) {
    if (!signatureHeader || !rawBody) {
      throw new AppError('Missing Razorpay webhook signature or body', 400);
    }

    const payloadBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
    const expectedSig = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(payloadBuffer)
      .digest('hex');

    if (!timingSafeHexCompare(expectedSig, signatureHeader)) {
      throw new AppError('Invalid Razorpay webhook signature', 400);
    }

    let event;
    try {
      event = JSON.parse(payloadBuffer.toString('utf8'));
    } catch {
      throw new AppError('Invalid JSON webhook payload', 400);
    }

    const eventType = event.event;
    const entity = event.payload?.payment?.entity;

    if (eventType === 'payment.captured' && entity) {
      const { idempotent, payment, bookingTransition } = await paymentsRepository.capturePaymentAtomic({
        razorpayOrderId: entity.order_id,
        razorpayPaymentId: entity.id,
        method: entity.method || 'upi',
        actorLabel: 'razorpay-webhook',
        actorId: null,
      });

      if (!idempotent) {
        await this._emitCaptureEffects({ payment, bookingTransition });
      }

      return { received: true, idempotent, eventType, paymentId: payment.id };
    }

    if (eventType === 'payment.failed' && entity) {
      const { updated, payment } = await paymentsRepository.markFailedAtomic({
        razorpayOrderId: entity.order_id,
        razorpayPaymentId: entity.id,
        failureReason: entity.error_description || entity.error_reason || 'Payment failed',
      });

      if (updated && payment) {
        emitPaymentStatus({
          studentId: payment.studentId,
          paymentId: payment.id,
          status: 'failed',
        });
      }
      return { received: true, updated, eventType, paymentId: payment?.id || null };
    }

    return { received: true, ignored: true, eventType };
  }

  async _emitCaptureEffects({ payment, bookingTransition }) {
    emitPaymentStatus({
      studentId: payment.studentId,
      paymentId: payment.id,
      status: 'captured',
      receiptUrl: payment.receiptUrl,
    });

    if (bookingTransition) {
      emitBedLock({
        bedId: bookingTransition.bedId,
        roomId: bookingTransition.roomId,
        hostelId: bookingTransition.hostelId,
        floorId: bookingTransition.floorId,
        status: 'pending_assignment',
        lockExpiresAt: bookingTransition.lockExpiresAt,
      });
    }

    const title = 'Payment Confirmed';
    const body = `Payment of INR ${(payment.amountPaise / 100).toFixed(2)} received.`;
    await notificationsRepository.createNotification({
      userId: payment.studentId,
      type: 'payment.captured',
      title,
      body,
      channel: 'both',
      data: { paymentId: payment.id, receiptUrl: payment.receiptUrl },
    });

    emitNotificationNew({
      userId: payment.studentId,
      type: 'payment.captured',
      title,
      body,
      data: { paymentId: payment.id, receiptUrl: payment.receiptUrl },
    });
  }

  async getMyPayments(studentId) {
    const payments = await paymentsRepository.listByStudent(studentId);
    return { payments };
  }
}

export const paymentsService = new PaymentsService();
export { PaymentsService };
