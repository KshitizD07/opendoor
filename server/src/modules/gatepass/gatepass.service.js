import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import { gatepassRepository } from './gatepass.repository.js';
import { assertWardenHostelAccess } from '../../middleware/authorize.js';
import { recordAuditLog } from '../../middleware/audit.js';
import {
  emitGatepassNew,
  emitGatepassDecided,
  emitGatepassRevoked,
  emitExtensionRequested,
  emitExtensionDecided,
  emitNotificationNew,
} from '../../sockets/events.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { SEED_IDS } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function signGatepassQrToken(pass) {
  const nowSec = Math.floor(Date.now() / 1000);
  const validUntilMs = pass.validUntil
    ? new Date(pass.validUntil).getTime()
    : new Date(pass.expectedReturnAt).getTime() + 30 * 60_000;
  const expiresInSec = Math.max(60, Math.floor((validUntilMs - Date.now()) / 1000) + 3600);

  return jwt.sign(
    {
      jti: pass.qrJti,
      sub: pass.id,
      studentId: pass.studentId,
      hostelId: pass.hostelId,
      version: pass.version || 1,
      qrSecretVersion: pass.qrSecretVersion || 1,
      validFrom: pass.validFrom,
      validUntil: pass.validUntil,
      iat: nowSec,
    },
    env.QR_JWT_SECRET,
    { expiresIn: expiresInSec }
  );
}

class GatepassService {
  /**
   * Evaluate day_class & holiday rules engine to determine if a pass is required at expectedExitAt.
   */
  async evaluateRules({ hostelId, expectedExitAt }) {
    const exitDate = new Date(expectedExitAt);
    const dateStr = exitDate.toISOString().slice(0, 10);
    const isHoliday = await gatepassRepository.isHoliday(dateStr, hostelId);

    let dayClass = 'weekday';
    if (isHoliday) {
      dayClass = 'holiday';
    } else {
      const dow = exitDate.getUTCDay();
      if (dow === 0 || dow === 6) dayClass = 'weekend';
    }

    const rule = await gatepassRepository.getRuleForDayClass(hostelId, dayClass);
    if (!rule || !rule.passFreeFrom || !rule.passFreeTo) {
      return { required: true, dayClass, rule };
    }

    // Compare HH:MM:SS in IST/local or UTC time consistently
    const hhmmss = exitDate.toTimeString().slice(0, 8);
    const inFreeWindow = hhmmss >= rule.passFreeFrom && hhmmss <= rule.passFreeTo;

    return {
      required: !inFreeWindow,
      dayClass,
      rule,
    };
  }

  async createGatepass({ student, destination, reason, expectedExitAt, expectedReturnAt, force = false }) {
    const hostelId = student.hostelId || SEED_IDS.HOSTELS.NILGIRI_B;
    const evaluation = await this.evaluateRules({ hostelId, expectedExitAt });

    if (!evaluation.required && !force) {
      throw new AppError(
        `GatePass not required during pass-free window (${evaluation.dayClass}: ${evaluation.rule.passFreeFrom}-${evaluation.rule.passFreeTo}). Pass force=true to override.`,
        400
      );
    }

    const gatepass = await gatepassRepository.createGatepass({
      studentId: student.id,
      hostelId,
      destination,
      reason,
      expectedExitAt,
      expectedReturnAt,
    });

    emitGatepassNew({
      gatepassId: gatepass.id,
      student: {
        id: student.id,
        fullName: student.fullName,
        rollNumber: student.rollNumber,
      },
      hostelId,
      times: {
        expectedExitAt: gatepass.expectedExitAt,
        expectedReturnAt: gatepass.expectedReturnAt,
      },
    });

    return { gatepass, ruleApplied: evaluation };
  }

  async getMyGatepasses(studentId) {
    const gatepasses = await gatepassRepository.listByStudent(studentId);
    const activePass =
      gatepasses.find((g) => ['pending', 'approved', 'active', 'extension_requested'].includes(g.status)) ||
      null;
    return { gatepasses, activePass };
  }

  async getQrToken({ id, user }) {
    const pass = await gatepassRepository.findById(id);
    if (!pass) throw new AppError('GatePass not found', 404);
    if (user.role === 'student' && pass.studentId !== user.id) {
      throw new AppError('Forbidden', 403);
    }
    if (!['approved', 'active', 'extension_requested'].includes(pass.status)) {
      throw new AppError(`QR token unavailable when GatePass status is '${pass.status}'`, 409);
    }

    const qrToken = signGatepassQrToken(pass);
    return {
      qrToken,
      qrJti: pass.qrJti,
      version: pass.version,
      validFrom: pass.validFrom,
      validUntil: pass.validUntil,
      gatepass: pass,
    };
  }

  async cancelGatepass({ id, student, req }) {
    const { previousStatus, gatepass } = await gatepassRepository.cancelGatepass({
      id,
      studentId: student.id,
    });

    await recordAuditLog({
      actor: student,
      action: 'gatepass.cancel',
      entityType: 'gatepass',
      entityId: id,
      beforeJson: { status: previousStatus },
      afterJson: { status: 'cancelled' },
      req,
    });

    if (previousStatus === 'approved') {
      emitGatepassRevoked({
        gatepassId: gatepass.id,
        hostelId: gatepass.hostelId,
        qrJti: gatepass.qrJti,
      });
    }

    return { gatepass };
  }

  async getQueue({ status, hostelId }) {
    const gatepasses = await gatepassRepository.listQueue({ status, hostelId });
    return { gatepasses };
  }

  async decideGatepass({ id, warden, decision, approvedReturnAt, note, req }) {
    const existing = await gatepassRepository.findById(id);
    if (!existing) throw new AppError('GatePass not found', 404);

    await assertWardenHostelAccess(warden, existing.hostelId);
    const graceMinutes = await gatepassRepository.getWardenGraceMinutes(warden.id);

    const gatepass = await gatepassRepository.decideGatepass({
      id,
      warden,
      decision,
      approvedReturnAt,
      note,
      graceMinutes,
    });

    const qrToken = gatepass.status === 'approved' ? signGatepassQrToken(gatepass) : null;

    await recordAuditLog({
      actor: warden,
      action: `gatepass.${decision}`,
      entityType: 'gatepass',
      entityId: id,
      beforeJson: { status: existing.status },
      afterJson: { status: gatepass.status, approvedReturnAt: gatepass.approvedReturnAt },
      req,
    });

    await notificationsRepository.createNotification({
      userId: gatepass.studentId,
      type: `gatepass.${gatepass.status}`,
      title: `GatePass ${gatepass.status === 'approved' ? 'Approved' : 'Rejected'}`,
      body:
        gatepass.status === 'approved'
          ? `Your GatePass is approved until ${new Date(gatepass.approvedReturnAt).toISOString()}.`
          : `Your GatePass request was rejected${note ? `: ${note}` : '.'}`,
      channel: 'both',
      data: { gatepassId: gatepass.id },
    });

    emitGatepassDecided({
      gatepassId: gatepass.id,
      studentId: gatepass.studentId,
      status: gatepass.status,
      approvedReturnAt: gatepass.approvedReturnAt,
    });

    emitNotificationNew({
      userId: gatepass.studentId,
      type: `gatepass.${gatepass.status}`,
      title: `GatePass ${gatepass.status}`,
      body: `Status updated to ${gatepass.status}`,
      data: { gatepassId: gatepass.id },
    });

    return { gatepass, qrToken };
  }

  async requestExtension({ id, student, newReturnAt, reason }) {
    const gatepass = await gatepassRepository.requestExtension({
      id,
      studentId: student.id,
      newReturnAt,
      reason,
    });

    emitExtensionRequested({
      hostelId: gatepass.hostelId,
      gatepassId: gatepass.id,
      newReturnAt: gatepass.requestedReturnAt,
    });

    return { gatepass };
  }

  async decideExtension({ id, warden, decision, newReturnAt, note, req }) {
    const existing = await gatepassRepository.findById(id);
    if (!existing) throw new AppError('GatePass not found', 404);

    await assertWardenHostelAccess(warden, existing.hostelId);

    const gatepass = await gatepassRepository.decideExtension({
      id,
      warden,
      decision,
      newReturnAt,
      note,
    });

    const qrToken =
      decision === 'approve' ? signGatepassQrToken(gatepass) : null;

    await recordAuditLog({
      actor: warden,
      action: `gatepass.extension_${decision}`,
      entityType: 'gatepass',
      entityId: id,
      beforeJson: { version: existing.version, approvedReturnAt: existing.approvedReturnAt },
      afterJson: { version: gatepass.version, approvedReturnAt: gatepass.approvedReturnAt },
      req,
    });

    emitExtensionDecided({
      studentId: gatepass.studentId,
      gatepassId: gatepass.id,
      status: decision === 'approve' ? 'approved' : 'rejected',
      newReturnAt: gatepass.approvedReturnAt,
    });

    return { gatepass, qrToken };
  }

  async getRules() {
    const rules = await gatepassRepository.listRules();
    return { rules };
  }

  async updateRule({ hostelId, dayClass, passFreeFrom, passFreeTo, admin, req }) {
    const rule = await gatepassRepository.upsertRule({
      hostelId: hostelId ?? null,
      dayClass,
      passFreeFrom: passFreeFrom ?? null,
      passFreeTo: passFreeTo ?? null,
      updatedBy: admin.id,
    });

    await recordAuditLog({
      actor: admin,
      action: 'gatepass_rule.upsert',
      entityType: 'gatepass_rule',
      entityId: rule.id,
      afterJson: rule,
      req,
    });

    return { rule };
  }

  async updateWardenAlertPrefs({ warden, graceMinutes, criteria }) {
    const prefs = await gatepassRepository.upsertWardenAlertPrefs({
      wardenId: warden.id,
      graceMinutes,
      criteria,
    });
    return { prefs };
  }
}

export const gatepassService = new GatepassService();
export { GatepassService, signGatepassQrToken };
