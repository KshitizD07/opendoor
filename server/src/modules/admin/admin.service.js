import crypto from 'node:crypto';
import env from '../../config/env.js';
import { adminRepository } from './admin.repository.js';
import { authRepository } from '../auth/auth.repository.js';
import { sanitizeUser } from '../auth/auth.service.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { hashPassword } from '../../utils/password.js';
import { recordAuditLog } from '../../middleware/audit.js';
import { emitNotificationNew } from '../../sockets/events.js';
import { SEED_IDS } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function parseCsvRows(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return {
      rollNumber: obj.rollNumber || obj.roll_number,
      email: (obj.email || '').toLowerCase(),
      fullName: obj.fullName || obj.full_name,
      role: obj.role || 'student',
      status: obj.status || 'active',
      phone: obj.phone || undefined,
      gender: obj.gender || undefined,
      photoUrl: obj.photoUrl || obj.photo_url || undefined,
    };
  });
}

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val instanceof Date ? val.toISOString() : val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const head = headers.map(escapeCsvCell).join(',');
  const body = rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(','));
  return [head, ...body].join('\n');
}

class AdminService {
  async importUsers({ universityId = SEED_IDS.UNIVERSITY_ID, users, csv, admin, req }) {
    const roster = users && users.length > 0 ? users : parseCsvRows(csv || '');
    const defaultPass = env.SEED_DEFAULT_PASSWORD || crypto.randomBytes(16).toString('hex');
    const defaultHash = await hashPassword(defaultPass);

    const imported = [];
    const duplicates = [];

    for (const row of roster) {
      if (!row.email || !row.rollNumber || !row.fullName) {
        duplicates.push({ row, reason: 'missing_required_fields' });
        continue;
      }
      const byEmail = await authRepository.findByEmail(row.email);
      const byRoll = await authRepository.findByRollNumber(universityId, row.rollNumber);
      if (byEmail || byRoll) {
        duplicates.push({
          row,
          reason: byEmail ? 'duplicate_email' : 'duplicate_roll_number',
        });
        continue;
      }

      const passwordHash = row.password ? await hashPassword(row.password) : defaultHash;
      const created = await authRepository.createUser({
        universityId,
        rollNumber: row.rollNumber,
        email: row.email,
        fullName: row.fullName,
        passwordHash,
        role: row.role || 'student',
        status: row.status || 'active',
        phone: row.phone,
        gender: row.gender,
        photoUrl: row.photoUrl,
      });
      imported.push(sanitizeUser(created));
    }

    await recordAuditLog({
      actor: admin,
      action: 'users.bulk_import',
      entityType: 'user',
      entityId: 'bulk',
      afterJson: { importedCount: imported.length, skippedCount: duplicates.length },
      req,
    });

    return {
      importedCount: imported.length,
      skippedCount: duplicates.length,
      imported,
      duplicates,
    };
  }

  async listPendingUsers() {
    const users = await adminRepository.listPendingUsers();
    return { users };
  }

  async approveUser({ userId, admin, req }) {
    const existing = await authRepository.findById(userId);
    if (!existing) throw new AppError('User not found', 404);

    const updated = await authRepository.updateUser(userId, { status: 'active' });

    await recordAuditLog({
      actor: admin,
      action: 'user.approve',
      entityType: 'user',
      entityId: userId,
      beforeJson: { status: existing.status },
      afterJson: { status: 'active' },
      req,
    });

    await notificationsRepository.createNotification({
      userId,
      type: 'account.approved',
      title: 'Account Verified',
      body: 'Your residential account has been activated by administration.',
      channel: 'both',
      data: { userId },
    });
    emitNotificationNew({
      userId,
      type: 'account.approved',
      title: 'Account Verified',
      body: 'Your residential account has been activated.',
      data: { userId },
    });

    return { user: sanitizeUser(updated) };
  }

  async getDuplicates() {
    const duplicates = await adminRepository.findPotentialDuplicates();
    return { duplicates };
  }

  async mergeUsers({ sourceUserId, targetUserId, reason, admin, req }) {
    const src = await authRepository.findById(sourceUserId);
    const tgt = await authRepository.findById(targetUserId);
    if (!src || !tgt) throw new AppError('User not found', 404);

    const result = await adminRepository.mergeUsersAtomic({ sourceUserId, targetUserId });

    await recordAuditLog({
      actor: admin,
      action: 'profile.merge',
      entityType: 'user',
      entityId: targetUserId,
      beforeJson: { sourceUser: sanitizeUser(src), targetUser: sanitizeUser(tgt) },
      afterJson: { ...result, reason: reason || null },
      isManualAction: true,
      req,
    });

    return result;
  }

  async deleteUser({ userId, admin, req }) {
    const existing = await authRepository.findById(userId);
    if (!existing) throw new AppError('User not found', 404);

    const departed = await adminRepository.deleteOrDepartUser(userId);

    await recordAuditLog({
      actor: admin,
      action: 'user.delete',
      entityType: 'user',
      entityId: userId,
      beforeJson: { status: existing.status, email: existing.email },
      afterJson: { status: 'departed' },
      isManualAction: true,
      req,
    });

    return { user: departed };
  }

  async listBookingRounds() {
    return { rounds: await adminRepository.listBookingRounds() };
  }

  async createBookingRound({ payload, admin, req }) {
    const round = await adminRepository.createBookingRound({
      ...payload,
      createdBy: admin.id,
    });
    await recordAuditLog({
      actor: admin,
      action: 'booking_round.create',
      entityType: 'booking_round',
      entityId: round.id,
      afterJson: round,
      req,
    });
    return { round };
  }

  async listFeeStructures() {
    return { feeStructures: await adminRepository.listFeeStructures() };
  }

  async createFeeStructure({ payload, admin, req }) {
    const feeStructure = await adminRepository.upsertFeeStructure(payload);
    await recordAuditLog({
      actor: admin,
      action: 'fee_structure.upsert',
      entityType: 'fee_structure',
      entityId: feeStructure.id,
      afterJson: feeStructure,
      req,
    });
    return { feeStructure };
  }

  async listWardenAssignments() {
    return { assignments: await adminRepository.listWardenAssignments() };
  }

  async createWardenAssignment({ payload, admin, req }) {
    const warden = await authRepository.findById(payload.wardenId);
    if (!warden || warden.role !== 'warden') {
      throw new AppError('Target user is not a warden', 400);
    }
    const assignment = await adminRepository.createWardenAssignment({
      ...payload,
      assignedBy: admin.id,
    });
    await recordAuditLog({
      actor: admin,
      action: 'warden_assignment.create',
      entityType: 'warden_hostel_assignment',
      entityId: assignment.id,
      afterJson: assignment,
      req,
    });
    return { assignment };
  }

  async getAuditLogs(filters) {
    const logs = await adminRepository.listAuditLogs(filters);
    return { logs };
  }

  async exportScansCsv({ filters, admin, req }) {
    const rows = await adminRepository.listScansForExport(filters);
    const headers = [
      'id',
      'gatepassId',
      'studentId',
      'roll_number',
      'student_name',
      'direction',
      'scannedAt',
      'gateName',
      'guardId',
      'guard_name',
      'mode',
      'syncStatus',
      'replayFlagged',
      'manualReason',
    ];
    const normalizedRows = rows.map((r) => ({
      id: r.id,
      gatepassId: r.gatepass_id ?? r.gatepassId ?? '',
      studentId: r.student_id ?? r.studentId,
      roll_number: r.roll_number,
      student_name: r.student_name,
      direction: r.direction,
      scannedAt: r.scanned_at ?? r.scannedAt,
      gateName: r.gate_name ?? r.gateName,
      guardId: r.guard_id ?? r.guardId,
      guard_name: r.guard_name,
      mode: r.mode,
      syncStatus: r.sync_status ?? r.syncStatus,
      replayFlagged: r.replay_flagged ?? r.replayFlagged,
      manualReason: r.manual_reason ?? r.manualReason ?? '',
    }));

    await recordAuditLog({
      actor: admin,
      action: 'export.scans',
      entityType: 'export',
      entityId: 'scans_csv',
      afterJson: { filters, rowCount: normalizedRows.length },
      req,
    });

    return toCsv(headers, normalizedRows);
  }

  async exportPaymentsCsv({ filters, admin, req }) {
    const rows = await adminRepository.listPaymentsForExport(filters);
    const headers = [
      'id',
      'studentId',
      'roll_number',
      'student_name',
      'email',
      'purpose',
      'amountPaise',
      'currency',
      'status',
      'razorpayOrderId',
      'razorpayPaymentId',
      'method',
      'createdAt',
    ];
    const normalizedRows = rows.map((r) => ({
      id: r.id,
      studentId: r.student_id ?? r.studentId,
      roll_number: r.roll_number,
      student_name: r.student_name,
      email: r.email,
      purpose: r.purpose,
      amountPaise: r.amount_paise ?? r.amountPaise,
      currency: r.currency,
      status: r.status,
      razorpayOrderId: r.razorpay_order_id ?? r.razorpayOrderId ?? '',
      razorpayPaymentId: r.razorpay_payment_id ?? r.razorpayPaymentId ?? '',
      method: r.method ?? '',
      createdAt: r.created_at ?? r.createdAt,
    }));

    await recordAuditLog({
      actor: admin,
      action: 'export.payments',
      entityType: 'export',
      entityId: 'payments_csv',
      afterJson: { filters, rowCount: normalizedRows.length },
      req,
    });

    return toCsv(headers, normalizedRows);
  }
}

export const adminService = new AdminService();
export { AdminService };
