import { messagingService } from './messaging.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class MessagingController {
  async listConversations(req, res, next) {
    try {
      const data = await messagingService.listConversations(req.user);
      return sendSuccess(res, data, 'Conversations retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async createConversation(req, res, next) {
    try {
      const data = await messagingService.createConversation({
        user: req.user,
        ...req.body,
      });
      return sendCreated(res, data, 'Conversation created successfully');
    } catch (error) {
      next(error);
    }
  }

  async getMessages(req, res, next) {
    try {
      const data = await messagingService.getMessages({
        conversationId: req.params.id,
        user: req.user,
      });
      return sendSuccess(res, data, 'Messages retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req, res, next) {
    try {
      const data = await messagingService.sendMessage({
        conversationId: req.params.id,
        user: req.user,
        body: req.body.body,
      });
      return sendCreated(res, data, 'Message sent');
    } catch (error) {
      next(error);
    }
  }
}

export const messagingController = new MessagingController();
export { MessagingController };
