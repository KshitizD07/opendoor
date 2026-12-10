import { isPostgresMode, query, memoryStore } from '../db/index.js';
import { emitPaymentStatus } from '../sockets/events.js';

/**
 * Every 5 min: Reconcile payments stuck in 'created' > 15 min -> fail if uncaptured.
 */
export async function runPaymentSweepJob() {
  const cutoff = new Date(Date.now() - 15 * 60_000);
  let reconciledCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `UPDATE payments
       SET status = 'failed', failure_reason = 'payment_timeout_reconciled', updated_at = now()
       WHERE status = 'created' AND created_at < $1
       RETURNING id, student_id`,
      [cutoff]
    );
    for (const r of rows) {
      emitPaymentStatus({ studentId: r.student_id, paymentId: r.id, status: 'failed' });
      reconciledCount += 1;
    }
    return { reconciledCount };
  }

  for (const p of memoryStore.payments.values()) {
    if (p.status === 'created' && new Date(p.createdAt) < cutoff) {
      p.status = 'failed';
      p.failureReason = 'payment_timeout_reconciled';
      p.updatedAt = new Date();
      emitPaymentStatus({ studentId: p.studentId, paymentId: p.id, status: 'failed' });
      reconciledCount += 1;
    }
  }

  return { reconciledCount };
}
