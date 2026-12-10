import { z } from 'zod';

export const createConversationSchema = z.object({
  body: z.object({
    wardenId: z.string().uuid().optional(),
    studentId: z.string().uuid().optional(),
    subjectType: z.enum(['gatepass_extension', 'fine_dispute', 'general']).default('general'),
    subjectId: z.string().uuid().optional().nullable(),
    initialMessage: z.string().trim().min(1).max(2000).optional(),
  }),
});

export const conversationIdSchema = z.object({
  params: z.object({
    id: z.string().uuid('Conversation ID must be a valid UUID'),
  }),
});

export const sendMessageSchema = z.object({
  params: z.object({
    id: z.string().uuid('Conversation ID must be a valid UUID'),
  }),
  body: z.object({
    body: z.string({ required_error: 'Message body is required' }).trim().min(1).max(2000),
  }),
});
