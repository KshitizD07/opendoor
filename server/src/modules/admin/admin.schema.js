import { z } from 'zod';

export const importUsersSchema = z.object({
  body: z
    .object({
      universityId: z.string().uuid().optional(),
      csv: z.string().optional(),
      users: z
        .array(
          z.object({
            rollNumber: z.string().trim().min(1),
            email: z.string().trim().email().toLowerCase(),
            fullName: z.string().trim().min(2),
            role: z.enum(['student', 'warden', 'guard', 'super_admin']).default('student'),
            status: z.enum(['pending_verification', 'active']).default('active'),
            phone: z.string().trim().optional(),
            gender: z.enum(['male', 'female', 'other']).optional(),
            photoUrl: z.string().url().optional(),
            password: z.string().min(8).optional(),
          })
        )
        .optional(),
    })
    .refine((b) => Boolean(b.csv || (b.users && b.users.length > 0)), {
      message: 'Provide either users[] array or csv text',
    }),
});

export const userIdParamsSchema = z.object({
  params: z.object({
    id: z.string().uuid('User ID must be a valid UUID'),
  }),
});

export const mergeUsersSchema = z.object({
  body: z.object({
    sourceUserId: z.string().uuid('sourceUserId must be a valid UUID'),
    targetUserId: z.string().uuid('targetUserId must be a valid UUID'),
    reason: z.string().trim().max(300).optional(),
  }),
});

export const createBookingRoundSchema = z.object({
  body: z.object({
    type: z.enum(['semester', 'room_change']),
    name: z.string().trim().min(2).max(120),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    verificationDeadline: z.string().datetime(),
    collectPayment: z.boolean().default(true),
    isPaymentStepRequired: z.boolean().default(true),
  }),
});

export const createFeeStructureSchema = z.object({
  body: z.object({
    roundId: z.string().uuid(),
    hostelId: z.string().uuid(),
    roomType: z.enum(['double', 'triple']),
    amountPaise: z.coerce.number().int().positive(),
  }),
});

export const createWardenAssignmentSchema = z.object({
  body: z
    .object({
      wardenId: z.string().uuid(),
      hostelId: z.string().uuid(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      isActing: z.boolean().default(false),
    })
    .refine((b) => b.endDate >= b.startDate, {
      message: 'endDate must be >= startDate',
    }),
});

export const createHostelSchema = z.object({
  body: z.object({
    universityId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100),
    type: z.enum(['boys', 'girls']),
    address: z.string().trim().max(250).optional().nullable(),
  }),
});

export const createFloorSchema = z.object({
  body: z.object({
    hostelId: z.string().uuid(),
    floorNumber: z.coerce.number().int().positive(),
  }),
});

export const createRoomSchema = z.object({
  body: z.object({
    floorId: z.string().uuid(),
    hostelId: z.string().uuid(),
    roomNumber: z.string().trim().min(1).max(30),
    type: z.enum(['double', 'triple']),
  }),
});

export const createBedSchema = z.object({
  body: z.object({
    roomId: z.string().uuid(),
    hostelId: z.string().uuid(),
    label: z.string().trim().min(1).max(10),
    status: z.enum(['available', 'blocked']).default('available'),
  }),
});

export const updateBedStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum(['available', 'blocked']),
  }),
});

export const createHolidaySchema = z.object({
  body: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    name: z.string().trim().min(2).max(120),
    hostelId: z.string().uuid().nullable().optional(),
  }),
});
