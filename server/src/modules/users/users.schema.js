import { z } from 'zod';

export const updateProfileSchema = z.object({
  body: z.object({
    fullName: z
      .string()
      .trim()
      .min(1, 'Full name cannot be empty')
      .max(100, 'Full name cannot exceed 100 characters')
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{6,14}$/, 'Invalid phone number format. Must follow E.164')
      .optional()
      .nullable(),
    gender: z
      .enum(['male', 'female', 'other'], {
        errorMap: () => ({ message: "Gender must be 'male', 'female', or 'other'" }),
      })
      .optional()
      .nullable(),
  }),
});
