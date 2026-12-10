import { isPostgresMode, query, memoryStore } from '../../db/index.js';

/**
 * Notifications & Notification Preferences Repository.
 * Supports PostgreSQL and in-memory parity store seamlessly.
 */
class NotificationsRepository {
  getDefaultPreferences(userId) {
    const now = new Date();
    return {
      userId,
      emailNotifications: true,
      pushNotifications: true,
      gatepassUpdates: true,
      dueAlerts: true,
      emergencyAlerts: true,
      announcements: true,
      channel: 'both',
      createdAt: now,
      updatedAt: now,
    };
  }

  async findPreferencesByUserId(userId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        'SELECT * FROM notification_preferences WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      if (!rows[0]) {
        const defaults = this.getDefaultPreferences(userId);
        await query(
          `INSERT INTO notification_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
          [userId]
        );
        return defaults;
      }
      const r = rows[0];
      return {
        userId: r.user_id,
        emailNotifications: r.email_notifications,
        pushNotifications: r.push_notifications,
        gatepassUpdates: r.gatepass_updates,
        dueAlerts: r.due_alerts,
        emergencyAlerts: r.emergency_alerts,
        announcements: r.announcements,
        channel: r.channel,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }

    if (!memoryStore.notificationPreferences.has(userId)) {
      memoryStore.notificationPreferences.set(userId, this.getDefaultPreferences(userId));
    }
    return { ...memoryStore.notificationPreferences.get(userId) };
  }

  async updatePreferences(userId, updates) {
    if (isPostgresMode()) {
      await this.findPreferencesByUserId(userId);
      const colMap = {
        emailNotifications: 'email_notifications',
        pushNotifications: 'push_notifications',
        gatepassUpdates: 'gatepass_updates',
        dueAlerts: 'due_alerts',
        emergencyAlerts: 'emergency_alerts',
        announcements: 'announcements',
        channel: 'channel',
      };
      const sets = ['updated_at = now()'];
      const vals = [];
      let i = 1;
      for (const [k, v] of Object.entries(updates)) {
        if (colMap[k]) {
          sets.push(`${colMap[k]} = $${i++}`);
          vals.push(v);
        }
      }
      vals.push(userId);
      const { rows } = await query(
        `UPDATE notification_preferences SET ${sets.join(', ')} WHERE user_id = $${i} RETURNING *`,
        vals
      );
      const r = rows[0];
      return {
        userId: r.user_id,
        emailNotifications: r.email_notifications,
        pushNotifications: r.push_notifications,
        gatepassUpdates: r.gatepass_updates,
        dueAlerts: r.due_alerts,
        emergencyAlerts: r.emergency_alerts,
        announcements: r.announcements,
        channel: r.channel,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }

    const current = await this.findPreferencesByUserId(userId);
    const updated = {
      ...current,
      ...updates,
      updatedAt: new Date(),
    };
    memoryStore.notificationPreferences.set(userId, updated);
    return { ...updated };
  }

  async createNotification({ userId, type, title, body, channel = 'both', data = {} }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO notifications (user_id, type, title, body, channel, data)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [userId, type, title, body, channel, JSON.stringify(data)]
      );
      const r = rows[0];
      return {
        id: Number(r.id),
        userId: r.user_id,
        type: r.type,
        title: r.title,
        body: r.body,
        channel: r.channel,
        data: r.data,
        sentAt: r.sent_at,
        readAt: r.read_at,
      };
    }

    const record = {
      id: memoryStore._notificationSeq++,
      userId,
      type,
      title,
      body,
      channel,
      data,
      sentAt: new Date(),
      readAt: null,
    };
    memoryStore.notifications.push(record);
    return { ...record };
  }

  async listByUserId(userId, { limit = 50 } = {}) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM notifications WHERE user_id = $1 ORDER BY sent_at DESC LIMIT $2`,
        [userId, limit]
      );
      return rows.map((r) => ({
        id: Number(r.id),
        userId: r.user_id,
        type: r.type,
        title: r.title,
        body: r.body,
        channel: r.channel,
        data: r.data,
        sentAt: r.sent_at,
        readAt: r.read_at,
      }));
    }

    return memoryStore.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
      .slice(0, limit)
      .map((n) => ({ ...n }));
  }

  async markAsRead(userId, notificationId) {
    const idNum = Number(notificationId);
    if (isPostgresMode()) {
      const { rows } = await query(
        `UPDATE notifications SET read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2 RETURNING *`,
        [idNum, userId]
      );
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        id: Number(r.id),
        userId: r.user_id,
        type: r.type,
        title: r.title,
        body: r.body,
        channel: r.channel,
        data: r.data,
        sentAt: r.sent_at,
        readAt: r.read_at,
      };
    }

    const found = memoryStore.notifications.find((n) => n.id === idNum && n.userId === userId);
    if (!found) return null;
    if (!found.readAt) found.readAt = new Date();
    return { ...found };
  }
}

export const notificationsRepository = new NotificationsRepository();
export { NotificationsRepository };
