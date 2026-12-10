import { z } from 'zod';

/**
 * Zod validation schemas for Authentication routes.
 */
export const registerSchema = z.object({
  body: z.object({
    universityId: z
      .string({ required_error: 'University ID is required' })
      .uuid('University ID must be a valid UUID'),

    rollNumber: z
      .string({ required_error: 'Roll number is required' })
      .trim()
      .min(1, 'Roll number cannot be empty')
      .max(50, 'Roll number is too long'),

    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .email('Invalid email address format')
      .toLowerCase(),

    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters long')
      .max(128, 'Password is too long'),

    fullName: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters long')
      .max(100, 'Full name is too long'),

    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number format')
      .optional(),

    gender: z
      .enum(['male', 'female', 'other'], {
        errorMap: () => ({ message: "Gender must be 'male', 'female', or 'other'" }),
      })
      .optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .email('Invalid email address format')
      .toLowerCase(),
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required'),
  }),
});

export const mfaVerifySchema = z.object({
  body: z
    .object({
      code: z
        .string()
        .trim()
        .regex(/^\d{6}$/, 'TOTP code must be a 6-digit number')
        .optional(),
      token: z
        .string()
        .trim()
        .regex(/^\d{6}$/, 'TOTP code must be a 6-digit number')
        .optional(),
      mfaToken: z.string().trim().min(1).optional(),
    })
    .refine((data) => Boolean(data.code || data.token), {
      message: 'Authenticator code is required',
      path: ['code'],
    }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .email('Invalid email address format')
      .toLowerCase(),
  }),
});

export const resetPasswordSchema = z.object({
  body: z
    .object({
      token: z
        .string({ required_error: 'Reset token is required' })
        .trim()
        .min(10, 'Invalid reset token'),
      newPassword: z
        .string()
        .min(8, 'Password must be at least 8 characters long')
        .max(128, 'Password is too long')
        .optional(),
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters long')
        .max(128, 'Password is too long')
        .optional(),
    })
    .refine((b) => Boolean(b.newPassword || b.password), {
      message: 'New password is required',
      path: ['newPassword'],
    }),
});
