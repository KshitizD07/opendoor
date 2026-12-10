import crypto from 'node:crypto';
import env from '../../config/env.js';
import { isPostgresMode, query, withTransaction, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapPayment(p) {
  if (!p) return null;
  return {
    id: p.id,
    studentId: p.student_id ?? p.studentId,
    dueId: p.due_id ?? p.dueId ?? null,
    bookingId: p.booking_id ?? p.bookingId ?? null,
    purpose: p.purpose,
    amountPaise: Number(p.amount_paise ?? p.amountPaise),
    currency: p.currency || 'INR',
    status: p.status,
    razorpayOrderId: p.razorpay_order_id ?? p.razorpayOrderId ?? null,
    razorpayPaymentId: p.razorpay_payment_id ?? p.razorpayPaymentId ?? null,
    razorpaySignature: p.razorpay_signature ?? p.razorpaySignature ?? null,
    method: p.method ?? null,
    receiptUrl: p.receipt_url ?? p.receiptUrl ?? null,
    failureReason: p.failure_reason ?? p.failureReason ?? null,
    idempotencyKey: p.idempotency_key ?? p.idempotencyKey ?? null,
    createdAt: p.created_at ?? p.createdAt,
    updatedAt: p.updated_at ?? p.updatedAt,
  };
}

class PaymentsRepository {
  async findByIdempotencyKey(idempotencyKey) {
    if (!idempotencyKey) return null;
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1', [
        idempotencyKey,
      ]);
      return mapPayment(rows[0]);
    }
    for (const p of memoryStore.payments.values()) {
      if (p.idempotencyKey === idempotencyKey) return mapPayment(p);
    }
    return null;
  }

  async findByOrderId(orderId) {
    if (!orderId) return null;
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM payments WHERE razorpay_order_id = $1 LIMIT 1', [
        orderId,
      ]);
      return mapPayment(rows[0]);
    }
    for (const p of memoryStore.payments.values()) {
      if (p.razorpayOrderId === orderId) return mapPayment(p);
    }
    return null;
  }

  async listByStudent(studentId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM payments WHERE student_id = $1 ORDER BY created_at DESC`,
        [studentId]
      );
      return rows.map(mapPayment);
    }
    return Array.from(memoryStore.payments.values())
      .filter((p) => p.studentId === studentId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(mapPayment);
  }

  async createOrderAtomic({ student, bookingId = null, dueId = null, idempotencyKey }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const existingRes = await client.query(
          `SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1`,
          [idempotencyKey]
        );
        if (existingRes.rows[0]) {
          const existing = mapPayment(existingRes.rows[0]);
          if (existing.studentId !== student.id) {
            throw new AppError('Idempotency key belongs to another user', 409);
          }
          return { deduplicated: true, payment: existing };
        }

        let amountPaise = 0;
        let purpose = 'hostel_fee';

        if (bookingId) {
          const bkRes = await client.query(
            `SELECT b.*, r.type AS room_type, br.collect_payment
             FROM bookings b
             JOIN beds bd ON bd.id = b.bed_id
             JOIN rooms r ON r.id = bd.room_id
             JOIN booking_rounds br ON br.id = b.round_id
             WHERE b.id = $1 FOR UPDATE`,
            [bookingId]
          );
          const bk = bkRes.rows[0];
          if (!bk) throw new AppError('Booking not found', 404);
          if (bk.student_id !== student.id) throw new AppError('Forbidden', 403);
          if (!['soft_locked', 'payment_pending'].includes(bk.status)) {
            throw new AppError(`Booking in status '${bk.status}' cannot initiate payment`, 409);
          }
          if (!bk.collect_payment) {
            throw new AppError('Payment is not required for this booking round', 400);
          }

          const fsRes = await client.query(
            `SELECT amount_paise FROM fee_structures
             WHERE round_id = $1 AND hostel_id = $2 AND room_type = $3 LIMIT 1`,
            [bk.round_id, bk.hostel_id, bk.room_type]
          );
          if (!fsRes.rows[0]) {
            throw new AppError('Fee structure not configured for this room type', 400);
          }
          amountPaise = Number(fsRes.rows[0].amount_paise);
          purpose = 'hostel_fee';

          if (bk.status === 'soft_locked') {
            await client.query(`UPDATE bookings SET status = 'payment_pending' WHERE id = $1`, [
              bookingId,
            ]);
            await client.query(
              `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
               VALUES ($1, 'soft_locked', 'payment_pending', $2, $3, $4)`,
              [bookingId, student.id, student.fullName, JSON.stringify({ orderId })]
            );
          }
        } else if (dueId) {
          const dueRes = await client.query(`SELECT * FROM dues WHERE id = $1 FOR UPDATE`, [dueId]);
          const due = dueRes.rows[0];
          if (!due) throw new AppError('Due not found', 404);
          if (due.student_id !== student.id) throw new AppError('Forbidden', 403);
          if (due.status !== 'pending') {
            throw new AppError(`Due is already '${due.status}'`, 409);
          }
          amountPaise = Number(due.amount_paise);
          purpose = 'misc_due';
        }

        const payRes = await client.query(
          `INSERT INTO payments (
             student_id, due_id, booking_id, purpose, amount_paise, currency,
             status, razorpay_order_id, idempotency_key
           ) VALUES ($1,$2,$3,$4,$5,'INR','created',$6,$7) RETURNING *`,
          [student.id, dueId, bookingId, purpose, amountPaise, orderId, idempotencyKey]
        );
        return { deduplicated: false, payment: mapPayment(payRes.rows[0]) };
      }

      // MemoryStore tx
      const { store } = tx;
      for (const p of store.payments.values()) {
        if (p.idempotencyKey === idempotencyKey) {
          if (p.studentId !== student.id) {
            throw new AppError('Idempotency key belongs to another user', 409);
          }
          return { deduplicated: true, payment: mapPayment(p) };
        }
      }

      let amountPaise = 0;
      let purpose = 'hostel_fee';

      if (bookingId) {
        const bk = store.bookings.get(bookingId);
        if (!bk) throw new AppError('Booking not found', 404);
        if (bk.studentId !== student.id) throw new AppError('Forbidden', 403);
        if (!['soft_locked', 'payment_pending'].includes(bk.status)) {
          throw new AppError(`Booking in status '${bk.status}' cannot initiate payment`, 409);
        }
        const round = store.bookingRounds.get(bk.roundId);
        if (!round?.collectPayment) {
          throw new AppError('Payment is not required for this booking round', 400);
        }
        const bed = store.beds.get(bk.bedId);
        const room = bed ? store.rooms.get(bed.roomId) : null;
        const fs = Array.from(store.feeStructures.values()).find(
          (item) =>
            item.roundId === bk.roundId &&
            item.hostelId === bk.hostelId &&
            item.roomType === room?.type
        );
        if (!fs) throw new AppError('Fee structure not configured for this room type', 400);

        amountPaise = fs.amountPaise;
        purpose = 'hostel_fee';

        if (bk.status === 'soft_locked') {
          bk.status = 'payment_pending';
          bk.updatedAt = now;
          store.bookingEvents.push({
            id: store._bookingEventSeq++,
            bookingId,
            fromStatus: 'soft_locked',
            toStatus: 'payment_pending',
            actorId: student.id,
            actorLabel: student.fullName,
            meta: { orderId },
            createdAt: now,
          });
        }
      } else if (dueId) {
        const due = store.dues.get(dueId);
        if (!due) throw new AppError('Due not found', 404);
        if (due.studentId !== student.id) throw new AppError('Forbidden', 403);
        if (due.status !== 'pending') {
          throw new AppError(`Due is already '${due.status}'`, 409);
        }
        amountPaise = due.amountPaise;
        purpose = 'misc_due';
      }

      const id = crypto.randomUUID();
      const payment = {
        id,
        studentId: student.id,
        dueId,
        bookingId,
        purpose,
        amountPaise,
        currency: 'INR',
        status: 'created',
        razorpayOrderId: orderId,
        razorpayPaymentId: null,
        razorpaySignature: null,
        method: null,
        receiptUrl: null,
        failureReason: null,
        idempotencyKey,
        createdAt: now,
        updatedAt: now,
      };
      store.payments.set(id, payment);
      return { deduplicated: false, payment: mapPayment(payment) };
    });
  }

  async capturePaymentAtomic({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature = null,
    method = 'upi',
    actorLabel = 'checkout-verify',
    actorId = null,
  }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        // Idempotency on razorpay_payment_id or order already captured
        const byPayId = await client.query(
          `SELECT * FROM payments WHERE razorpay_payment_id = $1 LIMIT 1`,
          [razorpayPaymentId]
        );
        if (byPayId.rows[0] && byPayId.rows[0].status === 'captured') {
          return { idempotent: true, payment: mapPayment(byPayId.rows[0]), bookingTransition: null };
        }

        const { rows } = await client.query(
          `SELECT * FROM payments WHERE razorpay_order_id = $1 FOR UPDATE`,
          [razorpayOrderId]
        );
        const payment = rows[0];
        if (!payment) throw new AppError('Payment order not found', 404);

        if (payment.status === 'captured') {
          return { idempotent: true, payment: mapPayment(payment), bookingTransition: null };
        }

        const receiptUrl = `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/receipts/${payment.id}.pdf`;
        const updPay = await client.query(
          `UPDATE payments
           SET status = 'captured', razorpay_payment_id = $1, razorpay_signature = COALESCE($2, razorpay_signature),
               method = $3, receipt_url = $4, updated_at = now()
           WHERE id = $5 RETURNING *`,
          [razorpayPaymentId, razorpaySignature, method, receiptUrl, payment.id]
        );

        let bookingTransition = null;
        if (payment.booking_id) {
          const bkRes = await client.query(
            `SELECT b.*, bd.room_id, r.floor_id
             FROM bookings b
             JOIN beds bd ON bd.id = b.bed_id
             JOIN rooms r ON r.id = bd.room_id
             WHERE b.id = $1 FOR UPDATE`,
            [payment.booking_id]
          );
          const bk = bkRes.rows[0];
          if (bk && ['soft_locked', 'payment_pending'].includes(bk.status)) {
            await client.query(
              `UPDATE bookings SET status = 'pending_assignment', payment_id = $1 WHERE id = $2`,
              [payment.id, bk.id]
            );
            await client.query(`UPDATE beds SET status = 'pending_assignment' WHERE id = $1`, [
              bk.bed_id,
            ]);
            await client.query(
              `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
               VALUES ($1, $2, 'pending_assignment', $3, $4, $5)`,
              [bk.id, bk.status, actorId, actorLabel, JSON.stringify({ paymentId: payment.id, razorpayPaymentId })]
            );
            bookingTransition = {
              bookingId: bk.id,
              bedId: bk.bed_id,
              roomId: bk.room_id,
              floorId: bk.floor_id,
              hostelId: bk.hostel_id,
              lockExpiresAt: bk.lock_expires_at,
            };
          }
        }

        if (payment.due_id) {
          await client.query(
            `UPDATE dues SET status = 'paid', resolved_at = now() WHERE id = $1 AND status = 'pending'`,
            [payment.due_id]
          );
          await client.query(
            `INSERT INTO due_payments (due_id, payment_id, amount_paise)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [payment.due_id, payment.id, payment.amount_paise]
          );
        }

        return { idempotent: false, payment: mapPayment(updPay.rows[0]), bookingTransition };
      }

      // MemoryStore tx
      const { store } = tx;
      let payment = null;
      for (const p of store.payments.values()) {
        if (p.razorpayPaymentId === razorpayPaymentId && p.status === 'captured') {
          return { idempotent: true, payment: mapPayment(p), bookingTransition: null };
        }
        if (p.razorpayOrderId === razorpayOrderId) {
          payment = p;
        }
      }
      if (!payment) throw new AppError('Payment order not found', 404);
      if (payment.status === 'captured') {
        return { idempotent: true, payment: mapPayment(payment), bookingTransition: null };
      }

      const receiptUrl = `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/receipts/${payment.id}.pdf`;
      payment.status = 'captured';
      payment.razorpayPaymentId = razorpayPaymentId;
      if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
      payment.method = method;
      payment.receiptUrl = receiptUrl;
      payment.updatedAt = now;

      let bookingTransition = null;
      if (payment.bookingId) {
        const bk = store.bookings.get(payment.bookingId);
        if (bk && ['soft_locked', 'payment_pending'].includes(bk.status)) {
          const prevStatus = bk.status;
          bk.status = 'pending_assignment';
          bk.paymentId = payment.id;
          bk.updatedAt = now;

          const bed = store.beds.get(bk.bedId);
          const room = bed ? store.rooms.get(bed.roomId) : null;
          if (bed) {
            bed.status = 'pending_assignment';
            bed.updatedAt = now;
          }

          store.bookingEvents.push({
            id: store._bookingEventSeq++,
            bookingId: bk.id,
            fromStatus: prevStatus,
            toStatus: 'pending_assignment',
            actorId,
            actorLabel,
            meta: { paymentId: payment.id, razorpayPaymentId },
            createdAt: now,
          });

          bookingTransition = {
            bookingId: bk.id,
            bedId: bk.bedId,
            roomId: room?.id,
            floorId: room?.floorId,
            hostelId: bk.hostelId,
            lockExpiresAt: bk.lockExpiresAt,
          };
        }
      }

      if (payment.dueId) {
        const due = store.dues.get(payment.dueId);
        if (due && due.status === 'pending') {
          due.status = 'paid';
          due.resolvedAt = now;
          due.updatedAt = now;
        }
        store.duePayments.set(`${payment.dueId}:${payment.id}`, {
          dueId: payment.dueId,
          paymentId: payment.id,
          amountPaise: payment.amountPaise,
        });
      }

      return { idempotent: false, payment: mapPayment(payment), bookingTransition };
    });
  }

  async markFailedAtomic({ razorpayOrderId, razorpayPaymentId = null, failureReason = 'Payment failed' }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `SELECT * FROM payments WHERE razorpay_order_id = $1 FOR UPDATE`,
          [razorpayOrderId]
        );
        const p = rows[0];
        if (!p || p.status === 'captured' || p.status === 'failed') {
          return { updated: false, payment: mapPayment(p) };
        }
        const upd = await client.query(
          `UPDATE payments
           SET status = 'failed', razorpay_payment_id = COALESCE($1, razorpay_payment_id),
               failure_reason = $2, updated_at = now()
           WHERE id = $3 RETURNING *`,
          [razorpayPaymentId, failureReason, p.id]
        );
        return { updated: true, payment: mapPayment(upd.rows[0]) };
      }

      const { store } = tx;
      let p = null;
      for (const item of store.payments.values()) {
        if (item.razorpayOrderId === razorpayOrderId) {
          p = item;
          break;
        }
      }
      if (!p || p.status === 'captured' || p.status === 'failed') {
        return { updated: false, payment: mapPayment(p) };
      }
      p.status = 'failed';
      if (razorpayPaymentId) p.razorpayPaymentId = razorpayPaymentId;
      p.failureReason = failureReason;
      p.updatedAt = now;
      return { updated: true, payment: mapPayment(p) };
    });
  }
}

export const paymentsRepository = new PaymentsRepository();
export { PaymentsRepository };
