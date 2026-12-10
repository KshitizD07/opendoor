import { duesRepository } from './dues.repository.js';
import { authRepository } from '../auth/auth.repository.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { assertWardenHostelAccess } from '../../middleware/authorize.js';
import { recordAuditLog } from '../../middleware/audit.js';
import { emitNotificationNew } from '../../sockets/events.js';
import AppError from '../../utils/AppError.js';

class DuesService {
  async getMyDues(studentId) {
    const dues = await duesRepository.listByStudent(studentId);
    const totalPendingPaise = dues
      .filter((d) => d.status === 'pending')
      .reduce((sum, d) => sum + d.amountPaise, 0);
    const totalPaidPaise = dues
      .filter((d) => d.status === 'paid')
      .reduce((sum, d) => sum + d.amountPaise, 0);

    return {
      dues,
      summary: { totalPendingPaise, totalPaidPaise },
    };
  }

  async levyDue({ actor, studentId, type, description, amountPaise, dueDate, req }) {
    const student = await authRepository.findById(studentId);
    if (!student || student.role !== 'student') {
      throw new AppError('Student not found', 404);
    }

    if (actor.role === 'warden') {
      await assertWardenHostelAccess(actor, student.hostelId);
    }

    const due = await duesRepository.createDue({
      studentId,
      type,
      description,
      amountPaise,
      dueDate: dueDate || null,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actor,
      action: 'due.levy',
      entityType: 'due',
      entityId: due.id,
      afterJson: due,
      req,
    });

    const title = 'New Due Levied';
    const body = `${description} — INR ${(amountPaise / 100).toFixed(2)}`;
    await notificationsRepository.createNotification({
      userId: studentId,
      type: 'due.levied',
      title,
      body,
      channel: 'both',
      data: { dueId: due.id, amountPaise },
    });

    emitNotificationNew({
      userId: studentId,
      type: 'due.levied',
      title,
      body,
      data: { dueId: due.id, amountPaise },
    });

    return { due };
  }

  async disputeDue({ id, student, reason }) {
    const due = await duesRepository.findById(id);
    if (!due) throw new AppError('Due not found', 404);
    if (due.studentId !== student.id) throw new AppError('Forbidden', 403);
    if (due.status !== 'pending') {
      throw new AppError(`Cannot dispute due in status '${due.status}'`, 409);
    }

    const updated = await duesRepository.updateDue(id, {
      disputeStatus: 'open',
      disputeReason: reason,
    });

    if (due.createdBy) {
      const title = 'Fine Dispute Opened';
      const body = `${student.fullName} disputed due: ${due.description}`;
      await notificationsRepository.createNotification({
        userId: due.createdBy,
        type: 'due.disputed',
        title,
        body,
        channel: 'both',
        data: { dueId: due.id },
      });
      emitNotificationNew({
        userId: due.createdBy,
        type: 'due.disputed',
        title,
        body,
        data: { dueId: due.id },
      });
    }

    return { due: updated };
  }

  async waiveDue({ id, admin, req }) {
    const due = await duesRepository.findById(id);
    if (!due) throw new AppError('Due not found', 404);
    if (due.status !== 'pending') {
      throw new AppError(`Cannot waive due in status '${due.status}'`, 409);
    }

    const updated = await duesRepository.updateDue(id, {
      status: 'waived',
      disputeStatus: due.disputeStatus === 'open' ? 'resolved' : due.disputeStatus,
      resolvedBy: admin.id,
      resolvedAt: new Date(),
    });

    await recordAuditLog({
      actor: admin,
      action: 'due.waive',
      entityType: 'due',
      entityId: id,
      beforeJson: { status: due.status },
      afterJson: { status: 'waived' },
      req,
    });

    const title = 'Due Waived';
    const body = `Your due "${due.description}" has been waived.`;
    await notificationsRepository.createNotification({
      userId: due.studentId,
      type: 'due.waived',
      title,
      body,
      channel: 'both',
      data: { dueId: id },
    });
    emitNotificationNew({
      userId: due.studentId,
      type: 'due.waived',
      title,
      body,
      data: { dueId: id },
    });

    return { due: updated };
  }

  async respondDispute({ id, actor, resolution, response, adjustedAmountPaise, req }) {
    const due = await duesRepository.findById(id);
    if (!due) throw new AppError('Due not found', 404);

    if (actor.role === 'warden') {
      const student = await authRepository.findById(due.studentId);
      await assertWardenHostelAccess(actor, student?.hostelId);
    }

    if (due.disputeStatus !== 'open') {
      throw new AppError('No open dispute on this due', 409);
    }

    const updates = {
      disputeStatus: 'resolved',
      disputeResponse: response,
      resolvedBy: actor.id,
      resolvedAt: new Date(),
    };

    if (resolution === 'waive') {
      updates.status = 'waived';
    } else if (resolution === 'adjust') {
      if (!adjustedAmountPaise) {
        throw new AppError('adjustedAmountPaise is required when resolution is adjust', 400);
      }
      updates.amountPaise = adjustedAmountPaise;
    }

    const updated = await duesRepository.updateDue(id, updates);

    await recordAuditLog({
      actor,
      action: `due.dispute_${resolution}`,
      entityType: 'due',
      entityId: id,
      beforeJson: { status: due.status, amountPaise: due.amountPaise },
      afterJson: { status: updated.status, amountPaise: updated.amountPaise, response },
      req,
    });

    const title = 'Dispute Resolved';
    const body = `Resolution (${resolution}): ${response}`;
    await notificationsRepository.createNotification({
      userId: due.studentId,
      type: 'due.dispute_resolved',
      title,
      body,
      channel: 'both',
      data: { dueId: id, resolution },
    });
    emitNotificationNew({
      userId: due.studentId,
      type: 'due.dispute_resolved',
      title,
      body,
      data: { dueId: id, resolution },
    });

    return { due: updated };
  }
}

export const duesService = new DuesService();
export { DuesService };
