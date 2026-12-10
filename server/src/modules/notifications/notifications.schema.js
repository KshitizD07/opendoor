import { z } from 'zod';

export const updatePreferencesSchema = z.object({
  body: z.object({
    emailNotifications: z.boolean().optional(),
    pushNotifications: z.boolean().optional(),
    gatepassUpdates: z.boolean().optional(),
    dueAlerts: z.boolean().optional(),
    emergencyAlerts: z.boolean().optional(),
    announcements: z.boolean().optional(),
    channel: z
      .enum(['push', 'email', 'both'], {
        errorMap: () => ({ message: "Channel must be 'push', 'email', or 'both'" }),
      })
      .optional(),
  }),
});

export const notificationIdSchema = z.object({
  params: z.object({
    id: z.coerce.number().int().positive('Notification ID must be a positive integer'),
  }),
});
