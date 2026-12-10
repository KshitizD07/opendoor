import { notificationsRepository } from './notifications.repository.js';
import AppError from '../../utils/AppError.js';

class NotificationsService {
  async getPreferences(userId) {
    return notificationsRepository.findPreferencesByUserId(userId);
  }

  async updatePreferences(userId, updateData) {
    const allowedFields = [
      'emailNotifications',
      'pushNotifications',
      'gatepassUpdates',
      'dueAlerts',
      'emergencyAlerts',
      'announcements',
      'channel',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        updates[field] = updateData[field];
      }
    }

    return notificationsRepository.updatePreferences(userId, updates);
  }

  async listNotifications(userId, { limit = 50 } = {}) {
    const notifications = await notificationsRepository.listByUserId(userId, { limit });
    const unreadCount = notifications.filter((n) => !n.readAt).length;
    return { notifications, unreadCount };
  }

  async markAsRead(userId, notificationId) {
    const notification = await notificationsRepository.markAsRead(userId, notificationId);
    if (!notification) {
      throw new AppError('Notification not found', 404);
    }
    return { notification };
  }
}

export const notificationsService = new NotificationsService();
export { NotificationsService };
