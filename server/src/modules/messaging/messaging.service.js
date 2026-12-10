import { messagingRepository } from './messaging.repository.js';
import { authRepository } from '../auth/auth.repository.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { emitNotificationNew } from '../../sockets/events.js';
import { isPostgresMode, query, memoryStore, SEED_IDS } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

async function resolveDefaultWardenForStudent(student) {
  const today = new Date().toISOString().slice(0, 10);
  if (student?.hostelId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT warden_id FROM warden_hostel_assignments
         WHERE hostel_id = $1 AND start_date <= $2::date AND end_date >= $2::date
         LIMIT 1`,
        [student.hostelId, today]
      );
      if (rows[0]) return rows[0].warden_id;
    } else {
      for (const a of memoryStore.wardenHostelAssignments.values()) {
        if (a.hostelId === student.hostelId && a.startDate <= today && a.endDate >= today) {
          return a.wardenId;
        }
      }
    }
  }
  return SEED_IDS.USERS.WARDEN_SUNITA;
}

class MessagingService {
  async listConversations(user) {
    const conversations = await messagingRepository.listConversationsForUser(user);
    return { conversations };
  }

  async createConversation({ user, wardenId, studentId, subjectType, subjectId, initialMessage }) {
    let targetStudentId = studentId;
    let targetWardenId = wardenId;

    if (user.role === 'student') {
      targetStudentId = user.id;
      if (!targetWardenId) {
        targetWardenId = await resolveDefaultWardenForStudent(user);
      }
    } else if (user.role === 'warden') {
      targetWardenId = wardenId || user.id;
      if (!targetStudentId) throw new AppError('studentId is required', 400);
    } else {
      if (!targetStudentId || !targetWardenId) {
        throw new AppError('Both studentId and wardenId are required', 400);
      }
    }

    const student = await authRepository.findById(targetStudentId);
    const warden = await authRepository.findById(targetWardenId);
    if (!student || !warden) {
      throw new AppError('Participant user not found', 404);
    }

    const result = await messagingRepository.createConversation({
      studentId: targetStudentId,
      wardenId: targetWardenId,
      subjectType,
      subjectId: subjectId || null,
      initialMessage: initialMessage || null,
      senderId: user.id,
    });

    if (initialMessage) {
      const recipientId = user.id === targetStudentId ? targetWardenId : targetStudentId;
      await notificationsRepository.createNotification({
        userId: recipientId,
        type: 'message.new',
        title: `New message from ${user.fullName}`,
        body: initialMessage.slice(0, 120),
        channel: 'both',
        data: { conversationId: result.conversation.id },
      });
      emitNotificationNew({
        userId: recipientId,
        type: 'message.new',
        title: `New message from ${user.fullName}`,
        body: initialMessage.slice(0, 120),
        data: { conversationId: result.conversation.id },
      });
    }

    return result;
  }

  async getMessages({ conversationId, user }) {
    const conv = await messagingRepository.findConversationById(conversationId);
    if (!conv) throw new AppError('Conversation not found', 404);

    if (
      user.role !== 'super_admin' &&
      conv.studentId !== user.id &&
      conv.wardenId !== user.id
    ) {
      throw new AppError('Forbidden: You are not a participant in this conversation', 403);
    }

    const messages = await messagingRepository.getMessagesAndMarkRead({
      conversationId,
      readerId: user.id,
    });
    return { conversation: conv, messages };
  }

  async sendMessage({ conversationId, user, body }) {
    const conv = await messagingRepository.findConversationById(conversationId);
    if (!conv) throw new AppError('Conversation not found', 404);

    if (
      user.role !== 'super_admin' &&
      conv.studentId !== user.id &&
      conv.wardenId !== user.id
    ) {
      throw new AppError('Forbidden: You are not a participant in this conversation', 403);
    }

    const message = await messagingRepository.appendMessage({
      conversationId,
      senderId: user.id,
      body,
    });

    const recipientId = user.id === conv.studentId ? conv.wardenId : conv.studentId;
    await notificationsRepository.createNotification({
      userId: recipientId,
      type: 'message.new',
      title: `New message from ${user.fullName}`,
      body: body.slice(0, 120),
      channel: 'both',
      data: { conversationId, messageId: message.id },
    });
    emitNotificationNew({
      userId: recipientId,
      type: 'message.new',
      title: `New message from ${user.fullName}`,
      body: body.slice(0, 120),
      data: { conversationId, messageId: message.id },
    });

    return { message };
  }
}

export const messagingService = new MessagingService();
export { MessagingService };
