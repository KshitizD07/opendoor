import { z } from 'zod';

const singleScanItemSchema = z.object({
  clientScanId: z.string({ required_error: 'clientScanId is required' }).trim().min(1),
  gatepassJwt: z.string().trim().optional(),
  qrJti: z.string().trim().optional(),
  direction: z.enum(['exit', 'entry']),
  scannedAt: z.string().datetime().optional(),
  gateName: z.string().trim().min(1).default('Main Gate'),
});

export const scanSyncSchema = z.object({
  body: z
    .object({
      deviceId: z.string().trim().min(1).default('guard-scanner-01'),
      scans: z.array(singleScanItemSchema).min(1).max(100).optional(),
      // Single-scan shorthand support
      clientScanId: z.string().trim().min(1).optional(),
      gatepassJwt: z.string().trim().optional(),
      qrJti: z.string().trim().optional(),
      direction: z.enum(['exit', 'entry']).optional(),
      scannedAt: z.string().datetime().optional(),
      gateName: z.string().trim().min(1).optional(),
    })
    .refine((b) => Boolean(b.scans || (b.clientScanId && b.direction)), {
      message: 'Either scans[] array or single scan fields (clientScanId, direction) are required',
    }),
});

export const manualEntrySchema = z.object({
  body: z
    .object({
      studentId: z.string().uuid().optional(),
      rollNumber: z.string().trim().min(1).optional(),
      gatepassId: z.string().uuid().optional(),
      direction: z.enum(['exit', 'entry']),
      gateName: z.string().trim().min(1).default('Main Gate'),
      manualReason: z.string({ required_error: 'manualReason is required' }).trim().min(3).max(500),
      deviceId: z.string().trim().min(1).default('guard-manual-console'),
      clientScanId: z.string().trim().min(1).optional(),
    })
    .refine((b) => Boolean(b.studentId || b.rollNumber), {
      message: 'Either studentId or rollNumber is required',
    }),
});

export const lookupParamsSchema = z.object({
  params: z.object({
    rollNumber: z.string().trim().min(1),
  }),
});
