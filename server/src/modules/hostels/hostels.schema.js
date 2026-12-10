import { z } from 'zod';

export const bedAvailabilityQuerySchema = z.object({
  query: z.object({
    hostelId: z.string().trim().min(1).optional(),
    floorId: z.string().uuid('floorId must be a valid UUID').optional(),
    floorNumber: z.coerce.number().int().positive().optional(),
  }),
});
