import { bookingsRepository } from './bookings.repository.js';
import { hostelsRepository } from '../hostels/hostels.repository.js';
import { assertWardenHostelAccess, getWardenActiveHostelIds } from '../../middleware/authorize.js';
import { recordAuditLog } from '../../middleware/audit.js';
import { emitBedLock, emitBedUnlock, emitBedAssigned } from '../../sockets/events.js';
import AppError from '../../utils/AppError.js';

class BookingsService {
  async getCurrentRound() {
    const round = await bookingsRepository.getCurrentRound();
    if (!round) {
      return { round: null };
    }
    return { round };
  }

  async createBooking({ student, bedId, roundId, roommatePreference }) {
    let round = null;
    if (roundId) {
      round = await bookingsRepository.findRoundById(roundId);
      if (!round) throw new AppError('Booking round not found', 404);
      const now = new Date();
      if (now < new Date(round.startsAt) || now > new Date(round.endsAt)) {
        throw new AppError('Selected booking round is not currently open', 409);
      }
    } else {
      round = await bookingsRepository.getCurrentRound();
      if (!round) {
        throw new AppError('No active booking round is currently open', 409);
      }
    }

    const result = await bookingsRepository.lockBedAtomic({
      roundId: round.id,
      student,
      bedId,
      roommatePreference,
      lockMinutes: 10,
    });

    const feeAmountPaise = await bookingsRepository.getFeeAmountPaise(
      round.id,
      result.hostelId,
      result.roomType
    );

    emitBedLock({
      bedId: result.booking.bedId,
      roomId: result.roomId,
      hostelId: result.hostelId,
      floorId: result.floorId,
      status: 'soft_locked',
      lockExpiresAt: result.booking.lockExpiresAt,
    });

    const enriched = await bookingsRepository.findById(result.booking.id);
    return {
      booking: enriched,
      feeAmountPaise,
      round,
    };
  }

  async extendLock({ bookingId, student }) {
    const result = await bookingsRepository.extendLockAtomic({
      bookingId,
      student,
      extraMinutes: 10,
    });

    emitBedLock({
      bedId: result.booking.bedId,
      roomId: result.roomId,
      hostelId: result.hostelId,
      floorId: result.floorId,
      status: result.booking.status,
      lockExpiresAt: result.booking.lockExpiresAt,
    });

    return { booking: await bookingsRepository.findById(bookingId) };
  }

  async releaseBooking({ bookingId, student }) {
    const result = await bookingsRepository.releaseLockAtomic({
      bookingId,
      actor: student,
      reason: 'student_released',
      allowedStatuses: ['soft_locked', 'payment_pending'],
    });

    emitBedUnlock({
      bedId: result.bedId,
      roomId: result.roomId,
      hostelId: result.hostelId,
      floorId: result.floorId,
      status: 'available',
    });

    return { booking: result.booking };
  }

  async getMyBookings(studentId) {
    const history = await bookingsRepository.listByStudent(studentId);
    const currentBooking =
      history.find((b) =>
        ['soft_locked', 'payment_pending', 'pending_assignment', 'assigned'].includes(b.status)
      ) || null;
    if (currentBooking) {
      currentBooking.events = await bookingsRepository.getBookingEvents(currentBooking.id);
    }
    return { currentBooking, history };
  }

  async changeBed({ bookingId, student, newBedId }) {
    const roomChangeRound = await bookingsRepository.getCurrentRound({ type: 'room_change' });
    if (!roomChangeRound) {
      throw new AppError('Bed change is only allowed during an active room-change window', 409);
    }

    const result = await bookingsRepository.changeBedAtomic({
      bookingId,
      student,
      newBedId,
      roomChangeRound,
    });

    emitBedUnlock({
      bedId: result.oldBed.bedId,
      roomId: result.oldBed.roomId,
      hostelId: result.oldBed.hostelId,
      floorId: result.oldBed.floorId,
      status: 'available',
    });

    emitBedLock({
      bedId: result.newBed.bedId,
      roomId: result.newBed.roomId,
      hostelId: result.newBed.hostelId,
      floorId: result.newBed.floorId,
      status: result.booking.status,
      lockExpiresAt: result.booking.lockExpiresAt,
    });

    return { booking: await bookingsRepository.findById(result.booking.id) };
  }

  async vacate({ bookingId, student, reason }) {
    const booking = await bookingsRepository.requestVacate({
      bookingId,
      student,
      reason,
    });
    return { booking };
  }

  async getWardenStudents({ user, hostelId }) {
    let targetHostelIds;
    if (hostelId) {
      if (user.role === 'warden') {
        await assertWardenHostelAccess(user, hostelId);
      }
      targetHostelIds = [hostelId];
    } else if (user.role === 'super_admin') {
      const all = await hostelsRepository.listHostels();
      targetHostelIds = all.map((h) => h.id);
    } else {
      targetHostelIds = await getWardenActiveHostelIds(user.id);
    }

    const students = await bookingsRepository.listWardenStudents({ hostelIds: targetHostelIds });
    return { students };
  }

  async getWardenPendingBookings({ user, hostelId }) {
    let targetHostelIds;
    if (hostelId) {
      if (user.role === 'warden') {
        await assertWardenHostelAccess(user, hostelId);
      }
      targetHostelIds = [hostelId];
    } else if (user.role === 'super_admin') {
      const all = await hostelsRepository.listHostels();
      targetHostelIds = all.map((h) => h.id);
    } else {
      targetHostelIds = await getWardenActiveHostelIds(user.id);
    }

    const bookings = await bookingsRepository.listWardenPendingBookings({ hostelIds: targetHostelIds });
    return { bookings };
  }

  async verifyBooking({ bookingId, warden, note, req }) {
    const existing = await bookingsRepository.findById(bookingId);
    if (!existing) throw new AppError('Booking not found', 404);

    if (warden.role === 'warden') {
      await assertWardenHostelAccess(warden, existing.hostelId);
    }

    const result = await bookingsRepository.verifyBookingAtomic({
      bookingId,
      warden,
      note,
    });

    await recordAuditLog({
      actor: warden,
      action: 'bed.assign',
      entityType: 'booking',
      entityId: bookingId,
      beforeJson: { status: existing.status },
      afterJson: { status: 'assigned', bedId: result.bedId, studentId: result.studentId },
      req,
    });

    emitBedAssigned({
      bedId: result.bedId,
      roomId: result.roomId,
      hostelId: result.hostelId,
      floorId: result.floorId,
      studentId: result.studentId,
    });

    return { booking: await bookingsRepository.findById(bookingId) };
  }

  async approveVacate({ bookingId, warden, reason, req }) {
    const existing = await bookingsRepository.findById(bookingId);
    if (!existing) throw new AppError('Booking not found', 404);

    if (warden.role === 'warden') {
      await assertWardenHostelAccess(warden, existing.hostelId);
    }

    const result = await bookingsRepository.releaseLockAtomic({
      bookingId,
      actor: warden,
      reason: reason || 'vacate_approved',
      allowedStatuses: ['assigned', 'pending_assignment'],
    });

    await recordAuditLog({
      actor: warden,
      action: 'bed.vacate_approve',
      entityType: 'booking',
      entityId: bookingId,
      beforeJson: { status: existing.status },
      afterJson: { status: 'released', bedId: result.bedId },
      req,
    });

    emitBedUnlock({
      bedId: result.bedId,
      roomId: result.roomId,
      hostelId: result.hostelId,
      floorId: result.floorId,
      status: 'available',
    });

    return { booking: result.booking };
  }
}

export const bookingsService = new BookingsService();
export { BookingsService };
