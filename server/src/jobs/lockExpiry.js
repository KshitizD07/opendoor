import { isPostgresMode, query, memoryStore } from '../db/index.js';
import { bookingsRepository } from '../modules/bookings/bookings.repository.js';
import { notificationsRepository } from '../modules/notifications/notifications.repository.js';
import { emitBedUnlock, emitLockCountdown, emitNotificationNew } from '../sockets/events.js';

/**
 * Every 30s:
 * 1) Emit T-2min lock:countdown warning for active locks expiring within 120s.
 * 2) Release expired soft_locked/payment_pending bookings without captured payment.
 */
export async function runLockExpiryJob() {
  const now = new Date();
  let releasedCount = 0;
  let warnedCount = 0;

  if (isPostgresMode()) {
    const { rows: warnRows } = await query(
      `SELECT id, student_id, lock_expires_at
       FROM bookings
       WHERE status IN ('soft_locked', 'payment_pending')
         AND lock_expires_at > now()
         AND lock_expires_at <= now() + interval '120 seconds'`
    );
    for (const w of warnRows) {
      const secondsLeft = Math.max(0, Math.floor((new Date(w.lock_expires_at).getTime() - now.getTime()) / 1000));
      emitLockCountdown({ bookingId: w.id, studentId: w.student_id, secondsLeft });
      warnedCount += 1;
    }

    const { rows: expiredRows } = await query(
      `SELECT b.id, b.student_id
       FROM bookings b
       LEFT JOIN payments p ON p.booking_id = b.id AND p.status = 'captured'
       WHERE b.status IN ('soft_locked', 'payment_pending')
         AND b.lock_expires_at < now()
         AND p.id IS NULL`
    );

    for (const row of expiredRows) {
      try {
        const res = await bookingsRepository.releaseLockAtomic({
          bookingId: row.id,
          actor: null,
          reason: 'lock_ttl_expired',
          allowedStatuses: ['soft_locked', 'payment_pending'],
        });
        emitBedUnlock({
          bedId: res.bedId,
          roomId: res.roomId,
          hostelId: res.hostelId,
          floorId: res.floorId,
          status: 'available',
        });
        await notificationsRepository.createNotification({
          userId: row.student_id,
          type: 'booking.lock_expired',
          title: 'Bed Hold Expired',
          body: 'Your 10-minute bed hold expired before payment completion.',
          channel: 'both',
          data: { bookingId: row.id },
        });
        emitNotificationNew({
          userId: row.student_id,
          type: 'booking.lock_expired',
          title: 'Bed Hold Expired',
          body: 'Your 10-minute bed hold expired before payment completion.',
          data: { bookingId: row.id },
        });
        releasedCount += 1;
      } catch {
        // ignore race with concurrent payment capture
      }
    }

    return { releasedCount, warnedCount };
  }

  const candidates = Array.from(memoryStore.bookings.values()).filter((b) =>
    ['soft_locked', 'payment_pending'].includes(b.status)
  );

  for (const b of candidates) {
    const expMs = new Date(b.lockExpiresAt).getTime();
    const diffSec = Math.floor((expMs - now.getTime()) / 1000);

    if (diffSec > 0 && diffSec <= 120) {
      emitLockCountdown({ bookingId: b.id, studentId: b.studentId, secondsLeft: diffSec });
      warnedCount += 1;
      continue;
    }

    if (expMs < now.getTime()) {
      const hasCaptured = Array.from(memoryStore.payments.values()).some(
        (p) => p.bookingId === b.id && p.status === 'captured'
      );
      if (hasCaptured) continue;

      try {
        const res = await bookingsRepository.releaseLockAtomic({
          bookingId: b.id,
          actor: null,
          reason: 'lock_ttl_expired',
          allowedStatuses: ['soft_locked', 'payment_pending'],
        });
        emitBedUnlock({
          bedId: res.bedId,
          roomId: res.roomId,
          hostelId: res.hostelId,
          floorId: res.floorId,
          status: 'available',
        });
        await notificationsRepository.createNotification({
          userId: b.studentId,
          type: 'booking.lock_expired',
          title: 'Bed Hold Expired',
          body: 'Your 10-minute bed hold expired before payment completion.',
          channel: 'both',
          data: { bookingId: b.id },
        });
        emitNotificationNew({
          userId: b.studentId,
          type: 'booking.lock_expired',
          title: 'Bed Hold Expired',
          body: 'Your 10-minute bed hold expired before payment completion.',
          data: { bookingId: b.id },
        });
        releasedCount += 1;
      } catch {
        // ignore race
      }
    }
  }

  return { releasedCount, warnedCount };
}
