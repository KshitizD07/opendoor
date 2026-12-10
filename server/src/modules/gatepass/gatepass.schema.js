import { z } from 'zod';

export const createGatepassSchema = z.object({
  body: z
    .object({
      destination: z.string().trim().max(200).optional(),
      reason: z.string({ required_error: 'Reason is required' }).trim().min(3).max(500),
      expectedExitAt: z.string({ required_error: 'expectedExitAt is required' }).datetime(),
      expectedReturnAt: z.string({ required_error: 'expectedReturnAt is required' }).datetime(),
      force: z.boolean().optional(),
    })
    .refine((b) => new Date(b.expectedReturnAt) > new Date(b.expectedExitAt), {
      message: 'expectedReturnAt must be after expectedExitAt',
      path: ['expectedReturnAt'],
    }),
});

export const gatepassIdSchema = z.object({
  params: z.object({
    id: z.string().uuid('GatePass ID must be a valid UUID'),
  }),
});

export const decisionSchema = z.object({
  params: z.object({
    id: z.string().uuid('GatePass ID must be a valid UUID'),
  }),
  body: z.object({
    decision: z.enum(['approve', 'reject']),
    approvedReturnAt: z.string().datetime().optional(),
    note: z.string().trim().max(300).optional(),
  }),
});

export const extensionRequestSchema = z.object({
  params: z.object({
    id: z.string().uuid('GatePass ID must be a valid UUID'),
  }),
  body: z.object({
    newReturnAt: z.string({ required_error: 'newReturnAt is required' }).datetime(),
    reason: z.string().trim().max(300).optional(),
  }),
});

export const extensionDecisionSchema = z.object({
  params: z.object({
    id: z.string().uuid('GatePass ID must be a valid UUID'),
  }),
  body: z.object({
    decision: z.enum(['approve', 'reject']),
    newReturnAt: z.string().datetime().optional(),
    note: z.string().trim().max(300).optional(),
  }),
});

export const updateGatepassRuleSchema = z.object({
  body: z.object({
    hostelId: z.string().uuid().nullable().optional(),
    dayClass: z.enum(['weekday', 'weekend', 'holiday']),
    passFreeFrom: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Must be HH:MM or HH:MM:SS')
      .nullable()
      .optional(),
    passFreeTo: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Must be HH:MM or HH:MM:SS')
      .nullable()
      .optional(),
  }),
});

export const updateWardenAlertPrefsSchema = z.object({
  body: z.object({
    graceMinutes: z.coerce.number().int().min(0).max(240),
    criteria: z.record(z.unknown()).optional(),
  }),
});
