import { isPostgresMode, query, memoryStore } from '../db/index.js';
import { notificationsRepository } from '../modules/notifications/notifications.repository.js';
import { emitNotificationNew } from '../sockets/events.js';

/**
 * Daily 09:00: Send reminders for pending dues whose due_date falls within the next 48 hours.
 */
export async function runRemindersJob() {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const in48hStr = new Date(now.getTime() + 48 * 3600_000).toISOString().slice(0, 10);
  let remindedCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT id, student_id, description, amount_paise, due_date
       FROM dues
       WHERE status = 'pending' AND due_date IS NOT NULL
         AND due_date >= $1::date AND due_date <= $2::date`,
      [todayStr, in48hStr]
    );

    for (const d of rows) {
      const title = 'Upcoming Due Reminder';
      const body = `"${d.description}" (INR ${(Number(d.amount_paise) / 100).toFixed(2)}) is due on ${d.due_date}.`;
      await notificationsRepository.createNotification({
        userId: d.student_id,
        type: 'due.reminder',
        title,
        body,
        channel: 'both',
        data: { dueId: d.id, dueDate: d.due_date },
      });
      emitNotificationNew({
        userId: d.student_id,
        type: 'due.reminder',
        title,
        body,
        data: { dueId: d.id, dueDate: d.due_date },
      });
      remindedCount += 1;
    }
    return { remindedCount };
  }

  for (const d of memoryStore.dues.values()) {
    if (d.status !== 'pending' || !d.dueDate) continue;
    if (d.dueDate >= todayStr && d.dueDate <= in48hStr) {
      const title = 'Upcoming Due Reminder';
      const body = `"${d.description}" (INR ${(d.amountPaise / 100).toFixed(2)}) is due on ${d.dueDate}.`;
      await notificationsRepository.createNotification({
        userId: d.studentId,
        type: 'due.reminder',
        title,
        body,
        channel: 'both',
        data: { dueId: d.id, dueDate: d.dueDate },
      });
      emitNotificationNew({
        userId: d.studentId,
        type: 'due.reminder',
        title,
        body,
        data: { dueId: d.id, dueDate: d.dueDate },
      });
      remindedCount += 1;
    }
  }

  return { remindedCount };
}
