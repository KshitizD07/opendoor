import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

import app from '../src/app.js';
import env from '../src/config/env.js';
import { bootstrapDb, memoryStore, seedDatabase, SEED_IDS } from '../src/db/index.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { generateAccessToken } from '../src/utils/token.js';
import { socketEventBus } from '../src/sockets/events.js';

function makeToken(user) {
  return generateAccessToken({
    sub: user.id,
    role: user.role,
    status: user.status,
    scope: user.status === 'pending_verification' ? 'restricted' : 'full',
    hostelIds: [],
    tokenVersion: user.tokenVersion || 1,
    purpose: 'access',
  });
}

test('Task-Backend-03: Payments (Razorpay) & Dues Ledger', async (t) => {
  await seedDatabase({ force: true });
  await bootstrapDb();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const events = [];
  const onPay = ({ payload }) => events.push({ event: 'payment:status', payload });
  const onNotif = ({ payload }) => events.push({ event: 'notification:new', payload });
  socketEventBus.on('payment:status', onPay);
  socketEventBus.on('notification:new', onNotif);

  try {
    const aarav = await authRepository.findById(SEED_IDS.USERS.STUDENT_AARAV);
    const ishaan = await authRepository.findById(SEED_IDS.USERS.STUDENT_ISHAAN);
    const wardenSunita = await authRepository.findById(SEED_IDS.USERS.WARDEN_SUNITA);
    const wardenMeera = await authRepository.findById(SEED_IDS.USERS.WARDEN_MEERA);
    const admin = await authRepository.findById(SEED_IDS.USERS.ADMIN);

    const aaravToken = makeToken(aarav);
    const ishaanToken = makeToken(ishaan);
    const sunitaToken = makeToken(wardenSunita);
    const meeraToken = makeToken(wardenMeera);
    const adminToken = makeToken(admin);

    await t.test('Booking order idempotency -> bad sig 400 -> valid checkout verify -> pending_assignment', async () => {
      // Find an available bed in Nilgiri-B
      const gridRes = await fetch(
        `${baseUrl}/api/v1/beds/availability?hostelId=${SEED_IDS.HOSTELS.NILGIRI_B}`,
        { headers: { Authorization: `Bearer ${ishaanToken}` } }
      );
      const availBed = (await gridRes.json()).data.rooms
        .flatMap((r) => r.beds)
        .find((b) => b.status === 'available');

      const bookRes = await fetch(`${baseUrl}/api/v1/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({ bedId: availBed.id }),
      });
      assert.equal(bookRes.status, 201);
      const bookingId = (await bookRes.json()).data.booking.id;

      // Create payment order with idempotencyKey
      const idempKey = `idem-bk-${bookingId}`;
      const ord1 = await fetch(`${baseUrl}/api/v1/payments/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({ bookingId, idempotencyKey: idempKey }),
      });
      assert.equal(ord1.status, 201);
      const ord1Json = await ord1.json();
      const orderId = ord1Json.data.razorpayOrder.id;

      // Retry with same idempotencyKey -> returns same order (200, deduplicated)
      const ord2 = await fetch(`${baseUrl}/api/v1/payments/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({ bookingId, idempotencyKey: idempKey }),
      });
      assert.equal(ord2.status, 200);
      const ord2Json = await ord2.json();
      assert.equal(ord2Json.data.deduplicated, true);
      assert.equal(ord2Json.data.razorpayOrder.id, orderId);

      // Bad signature -> 400, no state change
      const badVerify = await fetch(`${baseUrl}/api/v1/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({
          razorpayOrderId: orderId,
          razorpayPaymentId: 'pay_test_bad',
          razorpaySignature: 'invalid_hex_sig',
        }),
      });
      assert.equal(badVerify.status, 400);
      assert.equal(memoryStore.bookings.get(bookingId).status, 'payment_pending');

      // Valid HMAC signature -> 200, captured, booking -> pending_assignment
      const payId = 'pay_valid_001';
      const sig = crypto
        .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${payId}`)
        .digest('hex');

      const goodVerify = await fetch(`${baseUrl}/api/v1/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({
          razorpayOrderId: orderId,
          razorpayPaymentId: payId,
          razorpaySignature: sig,
        }),
      });
      assert.equal(goodVerify.status, 200);
      const verifyJson = await goodVerify.json();
      assert.equal(verifyJson.data.payment.status, 'captured');
      assert.ok(verifyJson.data.payment.receiptUrl);
      assert.equal(memoryStore.bookings.get(bookingId).status, 'pending_assignment');
      assert.ok(events.some((e) => e.event === 'payment:status' && e.payload.status === 'captured'));
      assert.ok(events.some((e) => e.event === 'notification:new'));

      const mineRes = await fetch(`${baseUrl}/api/v1/payments/mine`, {
        headers: { Authorization: `Bearer ${ishaanToken}` },
      });
      assert.equal(mineRes.status, 200);
      assert.equal((await mineRes.json()).data.payments.length, 1);
    });

    await t.test('Raw-body Razorpay webhook idempotency & Dues ledger (levy, dispute, respond, waive)', async () => {
      // Warden Meera (Aravalli-C) cannot levy fine on Aarav (Nilgiri-B) -> 403
      const wrongLevy = await fetch(`${baseUrl}/api/v1/dues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meeraToken}` },
        body: JSON.stringify({
          studentId: aarav.id,
          type: 'fine',
          description: 'Late curfew fine',
          amountPaise: 50000,
        }),
      });
      assert.equal(wrongLevy.status, 403);

      // Warden Sunita (Nilgiri-B) levies fine -> 201
      const levyRes = await fetch(`${baseUrl}/api/v1/dues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({
          studentId: aarav.id,
          type: 'fine',
          description: 'Room key replacement',
          amountPaise: 50000,
          dueDate: '2026-12-20',
        }),
      });
      assert.equal(levyRes.status, 201);
      const dueId = (await levyRes.json()).data.due.id;

      // Student disputes -> 200
      const dispRes = await fetch(`${baseUrl}/api/v1/dues/${dueId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({ reason: 'Returned original key at desk' }),
      });
      assert.equal(dispRes.status, 200);
      assert.equal((await dispRes.json()).data.due.disputeStatus, 'open');

      // Warden adjusts dispute -> 200 (25000 paise)
      const respRes = await fetch(`${baseUrl}/api/v1/dues/${dueId}/dispute/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({
          resolution: 'adjust',
          response: 'Reduced to administrative fee',
          adjustedAmountPaise: 25000,
        }),
      });
      assert.equal(respRes.status, 200);
      assert.equal((await respRes.json()).data.due.amountPaise, 25000);

      // Pay adjusted due via Razorpay order + double webhook delivery
      const ordRes = await fetch(`${baseUrl}/api/v1/payments/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({ dueId, idempotencyKey: `idem-due-${dueId}` }),
      });
      assert.equal(ordRes.status, 201);
      const orderId = (await ordRes.json()).data.razorpayOrder.id;

      const rawPayload = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_webhook_due_001',
              order_id: orderId,
              method: 'upi',
            },
          },
        },
      });
      const badHook = await fetch(`${baseUrl}/api/v1/webhooks/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': 'bad_sig',
        },
        body: rawPayload,
      });
      assert.equal(badHook.status, 400);

      const hookSig = crypto
        .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
        .update(rawPayload)
        .digest('hex');

      const hook1 = await fetch(`${baseUrl}/api/v1/webhooks/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': hookSig,
        },
        body: rawPayload,
      });
      assert.equal(hook1.status, 200);
      assert.equal((await hook1.json()).data.idempotent, false);
      assert.equal(memoryStore.dues.get(dueId).status, 'paid');

      // Second webhook delivery -> idempotent: true
      const hook2 = await fetch(`${baseUrl}/api/v1/webhooks/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': hookSig,
        },
        body: rawPayload,
      });
      assert.equal(hook2.status, 200);
      assert.equal((await hook2.json()).data.idempotent, true);

      // Admin waives seeded pending due for Aarav
      const seededDueId = '77777777-7777-4777-8777-777777777701';
      const nonAdminWaive = await fetch(`${baseUrl}/api/v1/dues/${seededDueId}/waive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sunitaToken}` },
      });
      assert.equal(nonAdminWaive.status, 403);

      const adminWaive = await fetch(`${baseUrl}/api/v1/dues/${seededDueId}/waive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminWaive.status, 200);
      assert.equal((await adminWaive.json()).data.due.status, 'waived');

      const myDues = await fetch(`${baseUrl}/api/v1/dues/mine`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(myDues.status, 200);
      assert.equal((await myDues.json()).data.summary.totalPendingPaise, 0);
    });
  } finally {
    socketEventBus.off('payment:status', onPay);
    socketEventBus.off('notification:new', onNotif);
    server.close();
  }
});
