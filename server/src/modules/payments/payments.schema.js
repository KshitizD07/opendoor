import { z } from 'zod';

export const createOrderSchema = z.object({
  body: z
    .object({
      bookingId: z.string().uuid('bookingId must be a valid UUID').optional(),
      dueId: z.string().uuid('dueId must be a valid UUID').optional(),
      idempotencyKey: z.string({ required_error: 'idempotencyKey is required' }).trim().min(4).max(128),
    })
    .refine((b) => Boolean(b.bookingId) !== Boolean(b.dueId), {
      message: 'Provide exactly one of bookingId or dueId',
    }),
});

export const verifyPaymentSchema = z.object({
  body: z.preprocess(
    (val) => {
      if (!val || typeof val !== 'object') return val;
      return {
        razorpayOrderId: val.razorpayOrderId || val.razorpay_order_id,
        razorpayPaymentId: val.razorpayPaymentId || val.razorpay_payment_id,
        razorpaySignature: val.razorpaySignature || val.razorpay_signature,
        method: val.method,
      };
    },
    z.object({
      razorpayOrderId: z.string({ required_error: 'razorpayOrderId is required' }).trim().min(1),
      razorpayPaymentId: z.string({ required_error: 'razorpayPaymentId is required' }).trim().min(1),
      razorpaySignature: z.string({ required_error: 'razorpaySignature is required' }).trim().min(1),
      method: z.string().trim().optional(),
    })
  ),
});
