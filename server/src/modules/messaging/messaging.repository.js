import crypto from 'node:crypto';
import { isPostgresMode, query, withTransaction, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapConv(c) {
  if (!c) return null;
  return {
    id: c.id,
    studentId: c.student_id ?? c.studentId,
    wardenId: c.warden_id ?? c.wardenId,
    subjectType: c.subject_type ?? c.subjectType,
    subjectId: c.subject_id ?? c.subjectId ?? null,
    createdAt: c.created_at ?? c.createdAt,
    lastMessageAt: c.last_message_at ?? c.lastMessageAt,
  };
}

function mapMsg(m) {
  if (!m) return null;
  return {
    id: Number(m.id),
    conversationId: m.conversation_id ?? m.conversationId,
    senderId: m.sender_id ?? m.senderId,
    body: m.body,
    sentAt: m.sent_at ?? m.sentAt,
    readAt: m.read_at ?? m.readAt ?? null,
  };
}

class MessagingRepository {
  async listConversationsForUser(user) {
    if (isPostgresMode()) {
      const isAdmin = user.role === 'super_admin';
      const { rows } = await query(
        `SELECT c.*,
                s.full_name AS student_name, s.roll_number AS student_roll,
                w.full_name AS warden_name,
                (SELECT COUNT(*)::int FROM messages m
                 WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread_count,
                (SELECT m.body FROM messages m
                 WHERE m.conversation_id = c.id ORDER BY m.sent_at DESC LIMIT 1) AS last_message
         FROM conversations c
         JOIN users s ON s.id = c.student_id
         JOIN users w ON w.id = c.warden_id
         ${isAdmin ? '' : 'WHERE c.student_id = $1 OR c.warden_id = $1'}
         ORDER BY c.last_message_at DESC`,
        [user.id]
      );
      return rows.map((r) => ({
        ...mapConv(r),
        studentName: r.student_name,
        studentRoll: r.student_roll,
        wardenName: r.warden_name,
        unreadCount: r.unread_count,
        lastMessage: r.last_message || null,
      }));
    }

    const isAdmin = user.role === 'super_admin';
    return Array.from(memoryStore.conversations.values())
      .filter((c) => isAdmin || c.studentId === user.id || c.wardenId === user.id)
      .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt))
      .map((c) => {
        const student = memoryStore.users.get(c.studentId);
        const warden = memoryStore.users.get(c.wardenId);
        const msgs = memoryStore.messages.filter((m) => m.conversationId === c.id);
        const unreadCount = msgs.filter((m) => m.senderId !== user.id && !m.readAt).length;
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1].body : null;
        return {
          ...mapConv(c),
          studentName: student?.fullName || null,
          studentRoll: student?.rollNumber || null,
          wardenName: warden?.fullName || null,
          unreadCount,
          lastMessage: lastMsg,
        };
      });
  }

  async findConversationById(id) {
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM conversations WHERE id = $1 LIMIT 1', [id]);
      return mapConv(rows[0]);
    }
    const c = memoryStore.conversations.get(id);
    return c ? mapConv(c) : null;
  }

  async createConversation({ studentId, wardenId, subjectType, subjectId = null, initialMessage = null, senderId }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `INSERT INTO conversations (student_id, warden_id, subject_type, subject_id, last_message_at)
           VALUES ($1,$2,$3,$4,$5) RETURNING *`,
          [studentId, wardenId, subjectType, subjectId, now]
        );
        const conv = mapConv(rows[0]);
        let message = null;
        if (initialMessage) {
          const msgRes = await client.query(
            `INSERT INTO messages (conversation_id, sender_id, body, sent_at)
             VALUES ($1,$2,$3,$4) RETURNING *`,
            [conv.id, senderId, initialMessage, now]
          );
          message = mapMsg(msgRes.rows[0]);
        }
        return { conversation: conv, message };
      }

      const { store } = tx;
      const id = crypto.randomUUID();
      const conv = {
        id,
        studentId,
        wardenId,
        subjectType,
        subjectId,
        createdAt: now,
        lastMessageAt: now,
      };
      store.conversations.set(id, conv);

      let message = null;
      if (initialMessage) {
        const msg = {
          id: store._messageSeq++,
          conversationId: id,
          senderId,
          body: initialMessage,
          sentAt: now,
          readAt: null,
        };
        store.messages.push(msg);
        message = mapMsg(msg);
      }
      return { conversation: mapConv(conv), message };
    });
  }

  async getMessagesAndMarkRead({ conversationId, readerId }) {
    if (isPostgresMode()) {
      await query(
        `UPDATE messages SET read_at = COALESCE(read_at, now())
         WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
        [conversationId, readerId]
      );
      const { rows } = await query(
        `SELECT m.*, u.full_name AS sender_name, u.role AS sender_role
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = $1
         ORDER BY m.sent_at ASC`,
        [conversationId]
      );
      return rows.map((r) => ({
        ...mapMsg(r),
        senderName: r.sender_name,
        senderRole: r.sender_role,
      }));
    }

    const now = new Date();
    return memoryStore.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt))
      .map((m) => {
        if (m.senderId !== readerId && !m.readAt) {
          m.readAt = now;
        }
        const sender = memoryStore.users.get(m.senderId);
        return {
          ...mapMsg(m),
          senderName: sender?.fullName || null,
          senderRole: sender?.role || null,
        };
      });
  }

  async appendMessage({ conversationId, senderId, body }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(
          `INSERT INTO messages (conversation_id, sender_id, body, sent_at)
           VALUES ($1,$2,$3,$4) RETURNING *`,
          [conversationId, senderId, body, now]
        );
        await client.query(`UPDATE conversations SET last_message_at = $1 WHERE id = $2`, [
          now,
          conversationId,
        ]);
        return mapMsg(rows[0]);
      }

      const { store } = tx;
      const conv = store.conversations.get(conversationId);
      if (!conv) throw new AppError('Conversation not found', 404);

      const msg = {
        id: store._messageSeq++,
        conversationId,
        senderId,
        body,
        sentAt: now,
        readAt: null,
      };
      store.messages.push(msg);
      conv.lastMessageAt = now;
      return mapMsg(msg);
    });
  }
}

export const messagingRepository = new MessagingRepository();
export { MessagingRepository };
