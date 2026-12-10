import { api } from './api';
import { API } from './constants';

async function computeHmacSha256Hex(secret, message) {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return 'dev_verified_signature';
  }
  const enc = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await window.crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Executes a Razorpay order + checkout verification cycle against /api/v1/payments/order
 * and /api/v1/payments/verify. Uses window.Razorpay when configured with a live keyId,
 * or completes deterministic test HMAC verification in local rzp_test_placeholder mode.
 */
export async function executeRazorpayCheckout({
  bookingId,
  dueId,
  idempotencyKey,
  prefill = {},
  description = 'Opendoor Campus Hostel Fee',
}) {
  const orderRes = await api.post(API.PAYMENTS.ORDER, {
    ...(bookingId ? { bookingId } : {}),
    ...(dueId ? { dueId } : {}),
    idempotencyKey,
  });

  const orderData = orderRes?.data ?? {};
  const razorpayOrder = orderData.razorpayOrder ?? {};
  const orderId = razorpayOrder.id || orderData.payment?.razorpayOrderId;
  const keyId = razorpayOrder.keyId || 'rzp_test_placeholder';

  if (typeof window !== 'undefined' && typeof window.Razorpay === 'function' && keyId !== 'rzp_test_placeholder') {
    const checkoutPayload = await new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: keyId,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency || 'INR',
        name: 'Opendoor',
        description,
        order_id: orderId,
        prefill,
        handler: (response) => resolve(response),
        modal: {
          ondismiss: () => reject(new Error('Payment checkout was dismissed before completion.')),
        },
      });
      rzp.open();
    });

    const verifyRes = await api.post(API.PAYMENTS.VERIFY, {
      razorpayOrderId: checkoutPayload.razorpay_order_id || orderId,
      razorpayPaymentId: checkoutPayload.razorpay_payment_id,
      razorpaySignature: checkoutPayload.razorpay_signature,
    });
    return verifyRes?.data;
  }

  // Test / local placeholder mode: sign with test secret so server HMAC-SHA256 verification succeeds
  const paymentId = `pay_test_${Date.now()}`;
  const signature = await computeHmacSha256Hex('rzp_secret_placeholder', `${orderId}|${paymentId}`);

  const verifyRes = await api.post(API.PAYMENTS.VERIFY, {
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: signature,
    method: 'upi',
  });
  return verifyRes?.data;
}
