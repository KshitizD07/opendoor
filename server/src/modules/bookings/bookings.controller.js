import { bookingsService } from './bookings.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class BookingsController {
  async getCurrentRound(req, res, next) {
    try {
      const data = await bookingsService.getCurrentRound();
      return sendSuccess(res, data, 'Current booking round retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async createBooking(req, res, next) {
    try {
      const data = await bookingsService.createBooking({
        student: req.user,
        bedId: req.body.bedId,
        roundId: req.body.roundId,
        roommatePreference: req.body.roommatePreference,
      });
      return sendCreated(res, data, 'Bed soft-locked for 10 minutes');
    } catch (error) {
      next(error);
    }
  }

  async extendLock(req, res, next) {
    try {
      const data = await bookingsService.extendLock({
        bookingId: req.params.id,
        student: req.user,
      });
      return sendSuccess(res, data, 'Booking lock extended by 10 minutes');
    } catch (error) {
      next(error);
    }
  }

  async releaseBooking(req, res, next) {
    try {
      const data = await bookingsService.releaseBooking({
        bookingId: req.params.id,
        student: req.user,
      });
      return sendSuccess(res, data, 'Booking lock released');
    } catch (error) {
      next(error);
    }
  }

  async getMyBookings(req, res, next) {
    try {
      const data = await bookingsService.getMyBookings(req.user.id);
      return sendSuccess(res, data, 'Student bookings retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async changeBed(req, res, next) {
    try {
      const data = await bookingsService.changeBed({
        bookingId: req.params.id,
        student: req.user,
        newBedId: req.body.newBedId,
      });
      return sendSuccess(res, data, 'Bed changed successfully');
    } catch (error) {
      next(error);
    }
  }

  async vacate(req, res, next) {
    try {
      const data = await bookingsService.vacate({
        bookingId: req.params.id,
        student: req.user,
        reason: req.body?.reason,
      });
      return sendSuccess(res, data, 'Vacate request submitted for warden approval');
    } catch (error) {
      next(error);
    }
  }

  async getWardenStudents(req, res, next) {
    try {
      const data = await bookingsService.getWardenStudents({
        user: req.user,
        hostelId: req.query.hostelId,
      });
      return sendSuccess(res, data, 'Hostel students retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async getWardenPendingBookings(req, res, next) {
    try {
      const data = await bookingsService.getWardenPendingBookings({
        user: req.user,
        hostelId: req.query.hostelId,
      });
      return sendSuccess(res, data, 'Pending verification bookings retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async verifyBooking(req, res, next) {
    try {
      const data = await bookingsService.verifyBooking({
        bookingId: req.params.id,
        warden: req.user,
        note: req.body?.note,
        req,
      });
      return sendSuccess(res, data, 'Student bed assignment verified');
    } catch (error) {
      next(error);
    }
  }

  async approveVacate(req, res, next) {
    try {
      const data = await bookingsService.approveVacate({
        bookingId: req.params.id,
        warden: req.user,
        reason: req.body?.reason,
        req,
      });
      return sendSuccess(res, data, 'Vacate approved and bed released');
    } catch (error) {
      next(error);
    }
  }
}

export const bookingsController = new BookingsController();
export { BookingsController };
