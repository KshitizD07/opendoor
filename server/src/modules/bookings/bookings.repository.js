import crypto from 'node:crypto';
import { isPostgresMode, query, withTransaction, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapRound(r) {
  if (!r) return null;
  return {
    id: r.id,
    type: r.type,
    name: r.name,
    startsAt: r.starts_at ?? r.startsAt,
    endsAt: r.ends_at ?? r.endsAt,
    verificationDeadline: r.verification_deadline ?? r.verificationDeadline,
    collectPayment: r.collect_payment ?? r.collectPayment,
    isPaymentStepRequired: r.is_payment_step_required ?? r.isPaymentStepRequired,
    createdBy: r.created_by ?? r.createdBy,
    createdAt: r.created_at ?? r.createdAt,
  };
}

function mapBooking(b) {
  if (!b) return null;
  return {
    id: b.id,
    roundId: b.round_id ?? b.roundId,
    studentId: b.student_id ?? b.studentId,
    hostelId: b.hostel_id ?? b.hostelId,
    bedId: b.bed_id ?? b.bedId,
    roommatePreference: b.roommate_preference ?? b.roommatePreference ?? null,
    status: b.status,
    lockedAt: b.locked_at ?? b.lockedAt,
    lockExpiresAt: b.lock_expires_at ?? b.lockExpiresAt,
    lockExtendedOnce: Boolean(b.lock_extended_once ?? b.lockExtendedOnce),
    paymentId: b.payment_id ?? b.paymentId ?? null,
    assignedAt: b.assigned_at ?? b.assignedAt ?? null,
    verifiedBy: b.verified_by ?? b.verifiedBy ?? null,
    verificationNote: b.verification_note ?? b.verificationNote ?? null,
    releasedAt: b.released_at ?? b.releasedAt ?? null,
    releaseReason: b.release_reason ?? b.releaseReason ?? null,
    vacateRequested: Boolean(b.vacateRequested),
    createdAt: b.created_at ?? b.createdAt,
    updatedAt: b.updated_at ?? b.updatedAt,
  };
}

class BookingsRepository {
  async getCurrentRound({ type } = {}) {
    if (isPostgresMode()) {
      const params = [];
      let typeClause = '';
      if (type) {
        params.push(type);
        typeClause = ` AND type = $${params.length}`;
      }
      const { rows } = await query(
        `SELECT * FROM booking_rounds
         WHERE starts_at <= now() AND ends_at >= now() ${typeClause}
         ORDER BY starts_at DESC LIMIT 1`,
        params
      );
      if (!rows[0]) return null;
      const round = mapRound(rows[0]);
      const feeRes = await query(
        `SELECT fs.*, h.name AS hostel_name
         FROM fee_structures fs
         JOIN hostels h ON h.id = fs.hostel_id
         WHERE fs.round_id = $1`,
        [round.id]
      );
      round.feeStructures = feeRes.rows.map((f) => ({
        id: f.id,
        roundId: f.round_id,
        hostelId: f.hostel_id,
        hostelName: f.hostel_name,
        roomType: f.room_type,
        amountPaise: Number(f.amount_paise),
      }));
      return round;
    }

    const now = new Date();
    const candidates = Array.from(memoryStore.bookingRounds.values())
      .filter((r) => {
        if (type && r.type !== type) return false;
        return new Date(r.startsAt) <= now && new Date(r.endsAt) >= now;
      })
      .sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));

    if (candidates.length === 0) return null;
    const round = { ...candidates[0] };
    round.feeStructures = Array.from(memoryStore.feeStructures.values())
      .filter((fs) => fs.roundId === round.id)
      .map((fs) => ({
        ...fs,
        hostelName: memoryStore.hostels.get(fs.hostelId)?.name || null,
      }));
    return round;
  }

  async findRoundById(roundId) {
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM booking_rounds WHERE id = $1 LIMIT 1', [roundId]);
      return mapRound(rows[0]);
    }
    const r = memoryStore.bookingRounds.get(roundId);
    return r ? { ...r } : null;
  }

  async getFeeAmountPaise(roundId, hostelId, roomType) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT amount_paise FROM fee_structures
         WHERE round_id = $1 AND hostel_id = $2 AND room_type = $3 LIMIT 1`,
        [roundId, hostelId, roomType]
      );
      return rows[0] ? Number(rows[0].amount_paise) : null;
    }
    for (const fs of memoryStore.feeStructures.values()) {
      if (fs.roundId === roundId && fs.hostelId === hostelId && fs.roomType === roomType) {
        return fs.amountPaise;
      }
    }
    return null;
  }

  async findById(bookingId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT b.*, r.floor_id, r.room_number, r.type AS room_type,
                f.floor_number, h.name AS hostel_name, bd.label AS bed_label,
                EXISTS (
                  SELECT 1 FROM booking_events be
                  WHERE be.booking_id = b.id AND (be.meta->>'vacateRequested')::boolean IS TRUE
                ) AS vacate_requested
         FROM bookings b
         JOIN beds bd ON bd.id = b.bed_id
         JOIN rooms r ON r.id = bd.room_id
         JOIN floors f ON f.id = r.floor_id
         JOIN hostels h ON h.id = b.hostel_id
         WHERE b.id = $1 LIMIT 1`,
        [bookingId]
      );
      if (!rows[0]) return null;
      const row = rows[0];
      return {
        ...mapBooking({ ...row, vacateRequested: row.vacate_requested }),
        hostelName: row.hostel_name,
        floorId: row.floor_id,
        floorNumber: row.floor_number,
        roomId: row.room_id,
        roomNumber: row.room_number,
        roomType: row.room_type,
        bedLabel: row.bed_label,
        bedCode: `${row.room_number}-${row.bed_label}`,
      };
    }

    const b = memoryStore.bookings.get(bookingId);
    if (!b) return null;
    return this._enrichMemoryBooking(b);
  }

  _enrichMemoryBooking(b) {
    const bed = memoryStore.beds.get(b.bedId);
    const room = bed ? memoryStore.rooms.get(bed.roomId) : null;
    const floor = room ? memoryStore.floors.get(room.floorId) : null;
    const hostel = memoryStore.hostels.get(b.hostelId);
    const vacateEvt = memoryStore.bookingEvents.some(
      (e) => e.bookingId === b.id && e.meta?.vacateRequested === true
    );
    const feeAmountPaise = room
      ? Array.from(memoryStore.feeStructures.values()).find(
          (fs) => fs.roundId === b.roundId && fs.hostelId === b.hostelId && fs.roomType === room.type
        )?.amountPaise ?? null
      : null;

    return {
      ...mapBooking(b),
      vacateRequested: b.status === 'assigned' && vacateEvt,
      hostelName: hostel?.name || null,
      floorId: room?.floorId || null,
      floorNumber: floor?.floorNumber || null,
      roomId: room?.id || null,
      roomNumber: room?.roomNumber || null,
      roomType: room?.type || null,
      bedLabel: bed?.label || null,
      bedCode: room && bed ? `${room.roomNumber}-${bed.label}` : null,
      feeAmountPaise,
    };
  }

  async listByStudent(studentId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT b.*, r.id AS room_id, r.floor_id, r.room_number, r.type AS room_type,
                f.floor_number, h.name AS hostel_name, bd.label AS bed_label,
                fs.amount_paise AS fee_amount_paise
         FROM bookings b
         JOIN beds bd ON bd.id = b.bed_id
         JOIN rooms r ON r.id = bd.room_id
         JOIN floors f ON f.id = r.floor_id
         JOIN hostels h ON h.id = b.hostel_id
         LEFT JOIN fee_structures fs ON fs.round_id = b.round_id AND fs.hostel_id = b.hostel_id AND fs.room_type = r.type
         WHERE b.student_id = $1
         ORDER BY b.created_at DESC`,
        [studentId]
      );
      return rows.map((row) => ({
        ...mapBooking(row),
        hostelName: row.hostel_name,
        floorId: row.floor_id,
        floorNumber: row.floor_number,
        roomId: row.room_id,
        roomNumber: row.room_number,
        roomType: row.room_type,
        bedLabel: row.bed_label,
        bedCode: `${row.room_number}-${row.bed_label}`,
        feeAmountPaise: row.fee_amount_paise ? Number(row.fee_amount_paise) : null,
      }));
    }

    return Array.from(memoryStore.bookings.values())
      .filter((b) => b.studentId === studentId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((b) => this._enrichMemoryBooking(b));
  }

  async getBookingEvents(bookingId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM booking_events WHERE booking_id = $1 ORDER BY created_at ASC`,
        [bookingId]
      );
      return rows.map((e) => ({
        id: Number(e.id),
        bookingId: e.booking_id,
        fromStatus: e.from_status,
        toStatus: e.to_status,
        actorId: e.actor_id,
        actorLabel: e.actor_label,
        meta: e.meta,
        createdAt: e.created_at,
      }));
    }
    return memoryStore.bookingEvents
      .filter((e) => e.bookingId === bookingId)
      .map((e) => ({ ...e }));
  }

  async lockBedAtomic({ roundId, student, bedId, roommatePreference, lockMinutes = 10 }) {
    return withTransaction(async (tx) => {
      const lockedAt = new Date();
      const lockExpiresAt = new Date(lockedAt.getTime() + lockMinutes * 60_000);

      if (tx.mode === 'postgres') {
        const { client } = tx;
        // 1. Check active student booking
        const activeCheck = await client.query(
          `SELECT id FROM bookings
           WHERE student_id = $1 AND status IN ('soft_locked', 'payment_pending', 'pending_assignment', 'assigned')
           LIMIT 1`,
          [student.id]
        );
        if (activeCheck.rows.length > 0) {
          throw new AppError('Student already holds an active booking or locked bed', 409);
        }

        // 2. Atomic conditional update on beds (row lock + partial unique index guard)
        const bedRes = await client.query(
          `UPDATE beds SET status = 'soft_locked', updated_at = now()
           WHERE id = $1 AND status = 'available'
           RETURNING *`,
          [bedId]
        );
        if (bedRes.rows.length === 0) {
          const existsRes = await client.query('SELECT id, status FROM beds WHERE id = $1', [bedId]);
          if (existsRes.rows.length === 0) {
            throw new AppError('Bed not found', 404);
          }
          throw new AppError('Bed is no longer available', 409);
        }
        const bed = bedRes.rows[0];

        const roomRes = await client.query(
          `SELECT r.*, f.floor_number FROM rooms r JOIN floors f ON f.id = r.floor_id WHERE r.id = $1`,
          [bed.room_id]
        );
        const room = roomRes.rows[0];

        // 3. Insert booking
        const bookingRes = await client.query(
          `INSERT INTO bookings (
             round_id, student_id, hostel_id, bed_id, roommate_preference,
             status, locked_at, lock_expires_at
           ) VALUES ($1,$2,$3,$4,$5,'soft_locked',$6,$7)
           RETURNING *`,
          [roundId, student.id, bed.hostel_id, bed.id, roommatePreference || null, lockedAt, lockExpiresAt]
        );
        const booking = bookingRes.rows[0];

        // 4. Link bed.current_booking_id
        await client.query(`UPDATE beds SET current_booking_id = $1 WHERE id = $2`, [booking.id, bed.id]);

        // 5. Record booking event
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, NULL, 'soft_locked', $2, $3, $4)`,
          [booking.id, student.id, student.fullName, JSON.stringify({ locked: true })]
        );

        return {
          booking: mapBooking(booking),
          roomId: room.id,
          floorId: room.floor_id,
          hostelId: bed.hostel_id,
          roomType: room.type,
        };
      }

      // MemoryStore atomic tx path
      const { store } = tx;
      const bed = store.beds.get(bedId);
      if (!bed) {
        throw new AppError('Bed not found', 404);
      }

      // Partial unique index: one_active_booking_per_student
      for (const existing of store.bookings.values()) {
        if (
          existing.studentId === student.id &&
          ['soft_locked', 'payment_pending', 'pending_assignment', 'assigned'].includes(existing.status)
        ) {
          throw new AppError('Student already holds an active booking or locked bed', 409);
        }
      }

      // Partial unique index: one_active_booking_per_bed
      if (bed.status !== 'available') {
        throw new AppError('Bed is no longer available', 409);
      }

      const room = store.rooms.get(bed.roomId);
      const bookingId = crypto.randomUUID();
      const booking = {
        id: bookingId,
        roundId,
        studentId: student.id,
        hostelId: bed.hostelId,
        bedId: bed.id,
        roommatePreference: roommatePreference || null,
        status: 'soft_locked',
        lockedAt,
        lockExpiresAt,
        lockExtendedOnce: false,
        paymentId: null,
        assignedAt: null,
        verifiedBy: null,
        verificationNote: null,
        releasedAt: null,
        releaseReason: null,
        createdAt: lockedAt,
        updatedAt: lockedAt,
      };

      bed.status = 'soft_locked';
      bed.currentBookingId = bookingId;
      bed.updatedAt = lockedAt;

      store.bookings.set(bookingId, booking);
      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId,
        fromStatus: null,
        toStatus: 'soft_locked',
        actorId: student.id,
        actorLabel: student.fullName,
        meta: { locked: true },
        createdAt: lockedAt,
      });

      return {
        booking: mapBooking(booking),
        roomId: room.id,
        floorId: room.floorId,
        hostelId: bed.hostelId,
        roomType: room.type,
      };
    });
  }

  async extendLockAtomic({ bookingId, student, extraMinutes = 10 }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `SELECT b.*, bd.room_id, r.floor_id
           FROM bookings b
           JOIN beds bd ON bd.id = b.bed_id
           JOIN rooms r ON r.id = bd.room_id
           WHERE b.id = $1 FOR UPDATE`,
          [bookingId]
        );
        const b = rows[0];
        if (!b) throw new AppError('Booking not found', 404);
        if (b.student_id !== student.id) throw new AppError('Forbidden', 403);
        if (!['soft_locked', 'payment_pending'].includes(b.status)) {
          throw new AppError('Only active soft-locked bookings can be extended', 409);
        }
        if (b.lock_extended_once) {
          throw new AppError('Booking lock can only be extended once', 409);
        }

        const base = Math.max(now.getTime(), new Date(b.lock_expires_at).getTime());
        const nextExpiry = new Date(base + extraMinutes * 60_000);

        const upd = await client.query(
          `UPDATE bookings
           SET lock_expires_at = $1, lock_extended_once = true
           WHERE id = $2 RETURNING *`,
          [nextExpiry, bookingId]
        );
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, $2, $2, $3, $4, $5)`,
          [bookingId, b.status, student.id, student.fullName, JSON.stringify({ extended: true, lockExpiresAt: nextExpiry })]
        );

        return {
          booking: mapBooking(upd.rows[0]),
          roomId: b.room_id,
          floorId: b.floor_id,
          hostelId: b.hostel_id,
        };
      }

      const { store } = tx;
      const b = store.bookings.get(bookingId);
      if (!b) throw new AppError('Booking not found', 404);
      if (b.studentId !== student.id) throw new AppError('Forbidden', 403);
      if (!['soft_locked', 'payment_pending'].includes(b.status)) {
        throw new AppError('Only active soft-locked bookings can be extended', 409);
      }
      if (b.lockExtendedOnce) {
        throw new AppError('Booking lock can only be extended once', 409);
      }

      const base = Math.max(now.getTime(), new Date(b.lockExpiresAt).getTime());
      b.lockExpiresAt = new Date(base + extraMinutes * 60_000);
      b.lockExtendedOnce = true;
      b.updatedAt = now;

      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId,
        fromStatus: b.status,
        toStatus: b.status,
        actorId: student.id,
        actorLabel: student.fullName,
        meta: { extended: true, lockExpiresAt: b.lockExpiresAt },
        createdAt: now,
      });

      const bed = store.beds.get(b.bedId);
      const room = bed ? store.rooms.get(bed.roomId) : null;
      return {
        booking: mapBooking(b),
        roomId: room?.id,
        floorId: room?.floorId,
        hostelId: b.hostelId,
      };
    });
  }

  async releaseLockAtomic({ bookingId, actor, reason = 'student_released', allowedStatuses = ['soft_locked', 'payment_pending'] }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `SELECT b.*, bd.room_id, r.floor_id
           FROM bookings b
           JOIN beds bd ON bd.id = b.bed_id
           JOIN rooms r ON r.id = bd.room_id
           WHERE b.id = $1 FOR UPDATE`,
          [bookingId]
        );
        const b = rows[0];
        if (!b) throw new AppError('Booking not found', 404);
        if (actor && actor.role === 'student' && b.student_id !== actor.id) {
          throw new AppError('Forbidden', 403);
        }
        if (!allowedStatuses.includes(b.status)) {
          throw new AppError(`Cannot release booking in status '${b.status}'`, 409);
        }

        const upd = await client.query(
          `UPDATE bookings
           SET status = 'released', released_at = $1, release_reason = $2
           WHERE id = $3 RETURNING *`,
          [now, reason, bookingId]
        );
        await client.query(
          `UPDATE beds SET status = 'available', current_booking_id = NULL WHERE id = $1`,
          [b.bed_id]
        );
        await client.query(
          `UPDATE users SET hostel_id = NULL, room_id = NULL, bed_id = NULL
           WHERE id = $1 AND bed_id = $2`,
          [b.student_id, b.bed_id]
        );
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, $2, 'released', $3, $4, $5)`,
          [bookingId, b.status, actor?.id || null, actor?.fullName || 'system', JSON.stringify({ reason })]
        );

        return {
          booking: mapBooking(upd.rows[0]),
          bedId: b.bed_id,
          roomId: b.room_id,
          floorId: b.floor_id,
          hostelId: b.hostel_id,
        };
      }

      const { store } = tx;
      const b = store.bookings.get(bookingId);
      if (!b) throw new AppError('Booking not found', 404);
      if (actor && actor.role === 'student' && b.studentId !== actor.id) {
        throw new AppError('Forbidden', 403);
      }
      if (!allowedStatuses.includes(b.status)) {
        throw new AppError(`Cannot release booking in status '${b.status}'`, 409);
      }

      const prevStatus = b.status;
      b.status = 'released';
      b.releasedAt = now;
      b.releaseReason = reason;
      b.updatedAt = now;

      const bed = store.beds.get(b.bedId);
      const room = bed ? store.rooms.get(bed.roomId) : null;
      if (bed) {
        bed.status = 'available';
        bed.currentBookingId = null;
        bed.updatedAt = now;
      }

      const student = store.users.get(b.studentId);
      if (student && student.bedId === b.bedId) {
        student.hostelId = null;
        student.roomId = null;
        student.bedId = null;
        student.updatedAt = now;
      }

      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId,
        fromStatus: prevStatus,
        toStatus: 'released',
        actorId: actor?.id || null,
        actorLabel: actor?.fullName || 'system',
        meta: { reason },
        createdAt: now,
      });

      return {
        booking: mapBooking(b),
        bedId: b.bedId,
        roomId: room?.id,
        floorId: room?.floorId,
        hostelId: b.hostelId,
      };
    });
  }

  async changeBedAtomic({ bookingId, student, newBedId, roomChangeRound }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      const targetStatus = roomChangeRound.isPaymentStepRequired ? 'soft_locked' : 'pending_assignment';
      const lockExpiresAt = new Date(now.getTime() + 10 * 60_000);

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const oldRes = await client.query(
          `SELECT b.*, bd.room_id, r.floor_id
           FROM bookings b
           JOIN beds bd ON bd.id = b.bed_id
           JOIN rooms r ON r.id = bd.room_id
           WHERE b.id = $1 FOR UPDATE`,
          [bookingId]
        );
        const oldBooking = oldRes.rows[0];
        if (!oldBooking) throw new AppError('Booking not found', 404);
        if (oldBooking.student_id !== student.id) throw new AppError('Forbidden', 403);
        if (!['assigned', 'soft_locked', 'pending_assignment'].includes(oldBooking.status)) {
          throw new AppError('Booking cannot be changed in its current state', 409);
        }
        if (oldBooking.bed_id === newBedId) {
          throw new AppError('New bed must differ from current bed', 400);
        }

        // Release old booking & bed
        await client.query(
          `UPDATE bookings SET status = 'released', released_at = $1, release_reason = 'room_change' WHERE id = $2`,
          [now, oldBooking.id]
        );
        await client.query(
          `UPDATE beds SET status = 'available', current_booking_id = NULL WHERE id = $1`,
          [oldBooking.bed_id]
        );
        await client.query(
          `UPDATE users SET hostel_id = NULL, room_id = NULL, bed_id = NULL WHERE id = $1 AND bed_id = $2`,
          [student.id, oldBooking.bed_id]
        );
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, $2, 'released', $3, $4, $5)`,
          [oldBooking.id, oldBooking.status, student.id, student.fullName, JSON.stringify({ roomChange: true, newBedId })]
        );

        // Lock new bed atomically
        const newBedRes = await client.query(
          `UPDATE beds SET status = $1, updated_at = now() WHERE id = $2 AND status = 'available' RETURNING *`,
          [targetStatus, newBedId]
        );
        if (newBedRes.rows.length === 0) {
          throw new AppError('Target bed is not available', 409);
        }
        const newBed = newBedRes.rows[0];
        const newRoomRes = await client.query(`SELECT * FROM rooms WHERE id = $1`, [newBed.room_id]);
        const newRoom = newRoomRes.rows[0];

        const newBookingRes = await client.query(
          `INSERT INTO bookings (
             round_id, student_id, hostel_id, bed_id, status, locked_at, lock_expires_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [roomChangeRound.id, student.id, newBed.hostel_id, newBed.id, targetStatus, now, lockExpiresAt]
        );
        const newBooking = newBookingRes.rows[0];

        await client.query(`UPDATE beds SET current_booking_id = $1 WHERE id = $2`, [newBooking.id, newBed.id]);
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, NULL, $2, $3, $4, $5)`,
          [newBooking.id, targetStatus, student.id, student.fullName, JSON.stringify({ roomChangeFrom: oldBooking.id })]
        );

        return {
          oldBed: { bedId: oldBooking.bed_id, roomId: oldBooking.room_id, floorId: oldBooking.floor_id, hostelId: oldBooking.hostel_id },
          newBed: { bedId: newBed.id, roomId: newRoom.id, floorId: newRoom.floor_id, hostelId: newBed.hostel_id },
          booking: mapBooking(newBooking),
        };
      }

      const { store } = tx;
      const oldBooking = store.bookings.get(bookingId);
      if (!oldBooking) throw new AppError('Booking not found', 404);
      if (oldBooking.studentId !== student.id) throw new AppError('Forbidden', 403);
      if (!['assigned', 'soft_locked', 'pending_assignment'].includes(oldBooking.status)) {
        throw new AppError('Booking cannot be changed in its current state', 409);
      }
      if (oldBooking.bedId === newBedId) {
        throw new AppError('New bed must differ from current bed', 400);
      }

      const newBed = store.beds.get(newBedId);
      if (!newBed || newBed.status !== 'available') {
        throw new AppError('Target bed is not available', 409);
      }

      const oldBed = store.beds.get(oldBooking.bedId);
      const oldRoom = oldBed ? store.rooms.get(oldBed.roomId) : null;
      const oldStatus = oldBooking.status;

      oldBooking.status = 'released';
      oldBooking.releasedAt = now;
      oldBooking.releaseReason = 'room_change';
      oldBooking.updatedAt = now;
      if (oldBed) {
        oldBed.status = 'available';
        oldBed.currentBookingId = null;
        oldBed.updatedAt = now;
      }

      const userRecord = store.users.get(student.id);
      if (userRecord && userRecord.bedId === oldBooking.bedId) {
        userRecord.hostelId = null;
        userRecord.roomId = null;
        userRecord.bedId = null;
        userRecord.updatedAt = now;
      }

      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId: oldBooking.id,
        fromStatus: oldStatus,
        toStatus: 'released',
        actorId: student.id,
        actorLabel: student.fullName,
        meta: { roomChange: true, newBedId },
        createdAt: now,
      });

      const newRoom = store.rooms.get(newBed.roomId);
      const newBookingId = crypto.randomUUID();
      const newBooking = {
        id: newBookingId,
        roundId: roomChangeRound.id,
        studentId: student.id,
        hostelId: newBed.hostelId,
        bedId: newBed.id,
        roommatePreference: null,
        status: targetStatus,
        lockedAt: now,
        lockExpiresAt,
        lockExtendedOnce: false,
        paymentId: null,
        assignedAt: null,
        verifiedBy: null,
        verificationNote: null,
        releasedAt: null,
        releaseReason: null,
        createdAt: now,
        updatedAt: now,
      };

      newBed.status = targetStatus;
      newBed.currentBookingId = newBookingId;
      newBed.updatedAt = now;
      store.bookings.set(newBookingId, newBooking);
      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId: newBookingId,
        fromStatus: null,
        toStatus: targetStatus,
        actorId: student.id,
        actorLabel: student.fullName,
        meta: { roomChangeFrom: oldBooking.id },
        createdAt: now,
      });

      return {
        oldBed: { bedId: oldBooking.bedId, roomId: oldRoom?.id, floorId: oldRoom?.floorId, hostelId: oldBooking.hostelId },
        newBed: { bedId: newBed.id, roomId: newRoom?.id, floorId: newRoom?.floorId, hostelId: newBed.hostelId },
        booking: mapBooking(newBooking),
      };
    });
  }

  async requestVacate({ bookingId, student, reason }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId]);
        const b = rows[0];
        if (!b) throw new AppError('Booking not found', 404);
        if (b.student_id !== student.id) throw new AppError('Forbidden', 403);
        if (b.status !== 'assigned') {
          throw new AppError('Only assigned bookings can be vacated', 409);
        }
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, 'assigned', 'assigned', $2, $3, $4)`,
          [bookingId, student.id, student.fullName, JSON.stringify({ vacateRequested: true, reason: reason || null })]
        );
        return this.findById(bookingId);
      }

      const { store } = tx;
      const b = store.bookings.get(bookingId);
      if (!b) throw new AppError('Booking not found', 404);
      if (b.studentId !== student.id) throw new AppError('Forbidden', 403);
      if (b.status !== 'assigned') {
        throw new AppError('Only assigned bookings can be vacated', 409);
      }
      b.updatedAt = now;
      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId,
        fromStatus: 'assigned',
        toStatus: 'assigned',
        actorId: student.id,
        actorLabel: student.fullName,
        meta: { vacateRequested: true, reason: reason || null },
        createdAt: now,
      });
      return this._enrichMemoryBooking(b);
    });
  }

  async verifyBookingAtomic({ bookingId, warden, note = null }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `SELECT b.*, bd.room_id, r.floor_id, br.collect_payment
           FROM bookings b
           JOIN beds bd ON bd.id = b.bed_id
           JOIN rooms r ON r.id = bd.room_id
           JOIN booking_rounds br ON br.id = b.round_id
           WHERE b.id = $1 FOR UPDATE`,
          [bookingId]
        );
        const b = rows[0];
        if (!b) throw new AppError('Booking not found', 404);
        if (b.status !== 'pending_assignment') {
          throw new AppError(`Booking must be in 'pending_assignment' state to verify (current: '${b.status}')`, 409);
        }
        if (b.collect_payment && !b.payment_id) {
          throw new AppError('System payment badge required before physical verification', 409);
        }

        const upd = await client.query(
          `UPDATE bookings
           SET status = 'assigned', assigned_at = $1, verified_by = $2, verification_note = $3
           WHERE id = $4 RETURNING *`,
          [now, warden.id, note, bookingId]
        );
        await client.query(`UPDATE beds SET status = 'assigned' WHERE id = $1`, [b.bed_id]);
        await client.query(
          `UPDATE users SET hostel_id = $1, room_id = $2, bed_id = $3 WHERE id = $4`,
          [b.hostel_id, b.room_id, b.bed_id, b.student_id]
        );
        await client.query(
          `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_label, meta)
           VALUES ($1, 'pending_assignment', 'assigned', $2, $3, $4)`,
          [bookingId, warden.id, warden.fullName, JSON.stringify({ note })]
        );

        return {
          booking: mapBooking(upd.rows[0]),
          bedId: b.bed_id,
          roomId: b.room_id,
          floorId: b.floor_id,
          hostelId: b.hostel_id,
          studentId: b.student_id,
        };
      }

      const { store } = tx;
      const b = store.bookings.get(bookingId);
      if (!b) throw new AppError('Booking not found', 404);
      if (b.status !== 'pending_assignment') {
        throw new AppError(`Booking must be in 'pending_assignment' state to verify (current: '${b.status}')`, 409);
      }

      const round = store.bookingRounds.get(b.roundId);
      if (round?.collectPayment && !b.paymentId) {
        throw new AppError('System payment badge required before physical verification', 409);
      }

      const bed = store.beds.get(b.bedId);
      const room = bed ? store.rooms.get(bed.roomId) : null;
      const student = store.users.get(b.studentId);

      b.status = 'assigned';
      b.assignedAt = now;
      b.verifiedBy = warden.id;
      b.verificationNote = note;
      b.updatedAt = now;

      if (bed) {
        bed.status = 'assigned';
        bed.updatedAt = now;
      }
      if (student) {
        student.hostelId = b.hostelId;
        student.roomId = room?.id || null;
        student.bedId = b.bedId;
        student.updatedAt = now;
      }

      store.bookingEvents.push({
        id: store._bookingEventSeq++,
        bookingId,
        fromStatus: 'pending_assignment',
        toStatus: 'assigned',
        actorId: warden.id,
        actorLabel: warden.fullName,
        meta: { note },
        createdAt: now,
      });

      return {
        booking: mapBooking(b),
        bedId: b.bedId,
        roomId: room?.id,
        floorId: room?.floorId,
        hostelId: b.hostelId,
        studentId: b.studentId,
      };
    });
  }

  async listWardenStudents({ hostelIds }) {
    if (!hostelIds || hostelIds.length === 0) return [];
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT u.id, u.roll_number, u.full_name, u.email, u.phone, u.status, u.hostel_id,
                h.name AS hostel_name, r.room_number, bd.label AS bed_label
         FROM users u
         LEFT JOIN hostels h ON h.id = u.hostel_id
         LEFT JOIN rooms r ON r.id = u.room_id
         LEFT JOIN beds bd ON bd.id = u.bed_id
         WHERE u.role = 'student' AND u.hostel_id = ANY($1::uuid[])
         ORDER BY u.full_name ASC`,
        [hostelIds]
      );
      return rows.map((r) => ({
        id: r.id,
        rollNumber: r.roll_number,
        fullName: r.full_name,
        email: r.email,
        phone: r.phone,
        status: r.status,
        hostelId: r.hostel_id,
        hostelName: r.hostel_name,
        roomNumber: r.room_number,
        bedLabel: r.bed_label,
        bedCode: r.room_number && r.bed_label ? `${r.room_number}-${r.bed_label}` : null,
      }));
    }

    const idSet = new Set(hostelIds);
    const items = [];
    for (const u of memoryStore.users.values()) {
      if (u.role === 'student' && u.hostelId && idSet.has(u.hostelId)) {
        const hostel = memoryStore.hostels.get(u.hostelId);
        const room = u.roomId ? memoryStore.rooms.get(u.roomId) : null;
        const bed = u.bedId ? memoryStore.beds.get(u.bedId) : null;
        items.push({
          id: u.id,
          rollNumber: u.rollNumber,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          status: u.status,
          hostelId: u.hostelId,
          hostelName: hostel?.name || null,
          roomNumber: room?.roomNumber || null,
          bedLabel: bed?.label || null,
          bedCode: room && bed ? `${room.roomNumber}-${bed.label}` : null,
        });
      }
    }
    return items.sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async listWardenPendingBookings({ hostelIds }) {
    if (!hostelIds || hostelIds.length === 0) return [];
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT b.*, u.full_name AS student_name, u.roll_number,
                h.name AS hostel_name, r.room_number, bd.label AS bed_label,
                p.razorpay_payment_id, p.amount_paise AS paid_amount_paise
         FROM bookings b
         JOIN users u ON u.id = b.student_id
         JOIN hostels h ON h.id = b.hostel_id
         JOIN beds bd ON bd.id = b.bed_id
         JOIN rooms r ON r.id = bd.room_id
         LEFT JOIN payments p ON p.id = b.payment_id
         WHERE b.hostel_id = ANY($1::uuid[])
           AND (
             b.status = 'pending_assignment'
             OR (b.status = 'assigned' AND EXISTS (
               SELECT 1 FROM booking_events be
               WHERE be.booking_id = b.id AND (be.meta->>'vacateRequested')::boolean IS TRUE
             ))
           )
         ORDER BY b.updated_at DESC`,
        [hostelIds]
      );
      return rows.map((row) => ({
        ...mapBooking(row),
        studentName: row.student_name,
        rollNumber: row.roll_number,
        hostelName: row.hostel_name,
        roomNumber: row.room_number,
        bedCode: `${row.room_number}-${row.bed_label}`,
        paymentRef: row.razorpay_payment_id || null,
        paidAmountPaise: row.paid_amount_paise ? Number(row.paid_amount_paise) : null,
      }));
    }

    const idSet = new Set(hostelIds);
    const items = [];
    for (const b of memoryStore.bookings.values()) {
      if (!idSet.has(b.hostelId)) continue;
      const enriched = this._enrichMemoryBooking(b);
      if (b.status === 'pending_assignment' || enriched.vacateRequested) {
        const student = memoryStore.users.get(b.studentId);
        const payment = b.paymentId ? memoryStore.payments.get(b.paymentId) : null;
        items.push({
          ...enriched,
          studentName: student?.fullName || null,
          rollNumber: student?.rollNumber || null,
          paymentRef: payment?.razorpayPaymentId || null,
          paidAmountPaise: payment?.amountPaise ?? enriched.feeAmountPaise,
        });
      }
    }
    return items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }
}

export const bookingsRepository = new BookingsRepository();
export { BookingsRepository };
