import { isPostgresMode, query, withTransaction, memoryStore } from '../db/index.js';
import { notificationsRepository } from '../modules/notifications/notifications.repository.js';
import { emitBedUnlock, emitNotificationNew } from '../sockets/events.js';

/**
 * Hourly: Expire pending_assignment bookings past round's verification_deadline
 * and release the held bed (no refund per policy).
 */
export async function runVerificationSweepJob() {
  const now = new Date();
  let expiredCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT b.id, b.student_id, b.bed_id, b.hostel_id, bd.room_id, r.floor_id
       FROM bookings b
       JOIN booking_rounds br ON br.id = b.round_id
       JOIN beds bd ON bd.id = b.bed_id
       JOIN rooms r ON r.id = bd.room_id
       WHERE b.status = 'pending_assignment'
         AND br.verification_deadline < now()`
    );

    for (const row of rows) {
      await withTransaction(async ({ client }) => {
        await client.query(
          `UPDATE bookings SET status = 'expired', released_at = now(), release_reason = 'verification_deadline_passed'
           WHERE id = $1 AND status = 'pending_assignment'`,
          [row.id]
        );
        await client.query(
          `UPDATE beds SET status = 'available', current_booking_id = NULL WHERE id = $1`,
          [row.bed_id]
        );
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, 'pending_assignment', 'expired', NULL, 'system', $2)`,
          [row.id, JSON.stringify({ reason: 'verification_deadline_passed' })]
        );
      });

      emitBedUnlock({
        bedId: row.bed_id,
        roomId: row.room_id,
        hostelId: row.hostel_id,
        floorId: row.floor_id,
        status: 'available',
      });
      await notificationsRepository.createNotification({
        userId: row.student_id,
        type: 'booking.verification_expired',
        title: 'Verification Window Expired',
        body: 'Physical check-in deadline passed; bed reservation expired.',
        channel: 'both',
        data: { bookingId: row.id },
      });
      emitNotificationNew({
        userId: row.student_id,
        type: 'booking.verification_expired',
        title: 'Verification Window Expired',
        body: 'Physical check-in deadline passed; bed reservation expired.',
        data: { bookingId: row.id },
      });
      expiredCount += 1;
    }

    return { expiredCount };
  }

  for (const b of memoryStore.bookings.values()) {
    if (b.status !== 'pending_assignment') continue;
    const round = memoryStore.bookingRounds.get(b.roundId);
    if (!round || new Date(round.verificationDeadline) >= now) continue;

    let roomInfo = {};
    await withTransaction(async ({ store }) => {
      const booking = store.bookings.get(b.id);
      if (!booking || booking.status !== 'pending_assignment') return;
      booking.status = 'expired';
      booking.releasedAt = now;
      booking.releaseReason = 'verification_deadline_passed';
      booking.updatedAt = now;

      const bed = store.beds.get(booking.bedId);
      const room = bed ? store.rooms.get(bed.roomId) : null;
      if (bed) {
        bed.status = 'available';
        bed.currentBookingId = null;
        bed.updatedAt = now;
      }
      roomInfo = { roomId: room?.id, floorId: room?.floorId };

      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId: booking.id,
        fromStatus: 'pending_assignment',
        toStatus: 'expired',
        actorId: null,
        actorLabel: 'system',
        meta: { reason: 'verification_deadline_passed' },
        createdAt: now,
      });
    });

    emitBedUnlock({
      bedId: b.bedId,
      roomId: roomInfo.roomId,
      hostelId: b.hostelId,
      floorId: roomInfo.floorId,
      status: 'available',
    });
    await notificationsRepository.createNotification({
      userId: b.studentId,
      type: 'booking.verification_expired',
      title: 'Verification Window Expired',
      body: 'Physical check-in deadline passed; bed reservation expired.',
      channel: 'both',
      data: { bookingId: b.id },
    });
    emitNotificationNew({
      userId: b.studentId,
      type: 'booking.verification_expired',
      title: 'Verification Window Expired',
      body: 'Physical check-in deadline passed; bed reservation expired.',
      data: { bookingId: b.id },
    });
    expiredCount += 1;
  }

  return { expiredCount };
}
