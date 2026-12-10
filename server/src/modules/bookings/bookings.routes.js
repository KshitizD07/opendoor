import { Router } from 'express';
import { bookingsController } from './bookings.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { bookingRateLimiter } from '../../middleware/rateLimit.js';
import {
  createBookingSchema,
  bookingIdParamsSchema,
  changeBedSchema,
  vacateBookingSchema,
  verifyBookingSchema,
  wardenStudentsQuerySchema,
} from './bookings.schema.js';

export const bookingRoundsRouter = Router();
bookingRoundsRouter.get(
  '/current',
  authenticate,
  bookingsController.getCurrentRound.bind(bookingsController)
);

export const bookingsRouter = Router();
bookingsRouter.get(
  '/mine',
  authenticate,
  bookingsController.getMyBookings.bind(bookingsController)
);

bookingsRouter.post(
  '/',
  authenticate,
  authorize('bookings:write'),
  bookingRateLimiter,
  validate(createBookingSchema),
  bookingsController.createBooking.bind(bookingsController)
);

bookingsRouter.post(
  '/:id/extend-lock',
  authenticate,
  authorize('bookings:write'),
  validate(bookingIdParamsSchema),
  bookingsController.extendLock.bind(bookingsController)
);

bookingsRouter.delete(
  '/:id',
  authenticate,
  authorize('bookings:write'),
  validate(bookingIdParamsSchema),
  bookingsController.releaseBooking.bind(bookingsController)
);

bookingsRouter.post(
  '/:id/change-bed',
  authenticate,
  authorize('bookings:write'),
  validate(changeBedSchema),
  bookingsController.changeBed.bind(bookingsController)
);

bookingsRouter.post(
  '/:id/vacate',
  authenticate,
  authorize('bookings:write'),
  validate(vacateBookingSchema),
  bookingsController.vacate.bind(bookingsController)
);

bookingsRouter.post(
  '/:id/verify',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(verifyBookingSchema),
  bookingsController.verifyBooking.bind(bookingsController)
);

bookingsRouter.post(
  '/:id/vacate-approve',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(vacateBookingSchema),
  bookingsController.approveVacate.bind(bookingsController)
);

export const wardenBookingsRouter = Router();
wardenBookingsRouter.get(
  '/students',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(wardenStudentsQuerySchema),
  bookingsController.getWardenStudents.bind(bookingsController)
);

wardenBookingsRouter.get(
  '/bookings/pending',
  authenticate,
  authorize('warden', 'super_admin'),
  validate(wardenStudentsQuerySchema),
  bookingsController.getWardenPendingBookings.bind(bookingsController)
);

export default bookingsRouter;
