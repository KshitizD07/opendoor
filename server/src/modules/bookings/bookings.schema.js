import { z } from 'zod';

export const createBookingSchema = z.object({
  body: z.object({
    bedId: z.string({ required_error: 'bedId is required' }).uuid('bedId must be a valid UUID'),
    roundId: z.string().uuid('roundId must be a valid UUID').optional(),
    roommatePreference: z.string().trim().max(120).optional().nullable(),
  }),
});

export const bookingIdParamsSchema = z.object({
  params: z.object({
    id: z.string().uuid('Booking ID must be a valid UUID'),
  }),
});

export const changeBedSchema = z.object({
  params: z.object({
    id: z.string().uuid('Booking ID must be a valid UUID'),
  }),
  body: z.object({
    newBedId: z.string({ required_error: 'newBedId is required' }).uuid('newBedId must be a valid UUID'),
  }),
});

export const vacateBookingSchema = z.object({
  params: z.object({
    id: z.string().uuid('Booking ID must be a valid UUID'),
  }),
  body: z
    .object({
      reason: z.string().trim().max(300).optional(),
    })
    .optional(),
});

export const verifyBookingSchema = z.object({
  params: z.object({
    id: z.string().uuid('Booking ID must be a valid UUID'),
  }),
  body: z
    .object({
      note: z.string().trim().max(300).optional(),
    })
    .optional(),
});

export const wardenStudentsQuerySchema = z.object({
  query: z.object({
    hostelId: z.string().uuid('hostelId must be a valid UUID').optional(),
  }),
});
