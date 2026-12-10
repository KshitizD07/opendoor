import { z } from 'zod';

export const createDueSchema = z.object({
  body: z.object({
    studentId: z.string({ required_error: 'studentId is required' }).uuid('studentId must be a valid UUID'),
    type: z.enum(['hostel_fee', 'fine', 'deposit', 'other']).default('fine'),
    description: z.string({ required_error: 'description is required' }).trim().min(3).max(500),
    amountPaise: z.coerce.number().int().positive('amountPaise must be a positive integer'),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must be YYYY-MM-DD').optional().nullable(),
  }),
});

export const dueIdParamsSchema = z.object({
  params: z.object({
    id: z.string().uuid('Due ID must be a valid UUID'),
  }),
});

export const disputeDueSchema = z.object({
  params: z.object({
    id: z.string().uuid('Due ID must be a valid UUID'),
  }),
  body: z.object({
    reason: z.string({ required_error: 'Dispute reason is required' }).trim().min(5).max(500),
  }),
});

export const respondDisputeSchema = z.object({
  params: z.object({
    id: z.string().uuid('Due ID must be a valid UUID'),
  }),
  body: z.object({
    resolution: z.enum(['uphold', 'waive', 'adjust']),
    response: z.string({ required_error: 'response is required' }).trim().min(3).max(500),
    adjustedAmountPaise: z.coerce.number().int().positive().optional(),
  }),
});
