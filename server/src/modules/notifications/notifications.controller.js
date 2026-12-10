import { notificationsService } from './notifications.service.js';
import { sendSuccess } from '../../utils/response.js';

class NotificationsController {
  async getPreferences(req, res, next) {
    try {
      const preferences = await notificationsService.getPreferences(req.user.id);
      return sendSuccess(
        res,
        { preferences },
        'Notification preferences retrieved successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  async updatePreferences(req, res, next) {
    try {
      const preferences = await notificationsService.updatePreferences(
        req.user.id,
        req.body
      );
      return sendSuccess(
        res,
        { preferences },
        'Notification preferences updated successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  async list(req, res, next) {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const data = await notificationsService.listNotifications(req.user.id, { limit });
      return sendSuccess(res, data, 'Notifications retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async markRead(req, res, next) {
    try {
      const data = await notificationsService.markAsRead(req.user.id, req.params.id);
      return sendSuccess(res, data, 'Notification marked as read');
    } catch (error) {
      next(error);
    }
  }
}

export const notificationsController = new NotificationsController();
export { NotificationsController };
