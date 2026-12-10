import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import { scansRepository } from './scans.repository.js';
import { gatepassRepository } from '../gatepass/gatepass.repository.js';
import { authRepository } from '../auth/auth.repository.js';
import { recordAuditLog } from '../../middleware/audit.js';
import { emitScanResult, emitNotificationNew } from '../../sockets/events.js';
import { notificationsRepository } from '../notifications/notifications.repository.js';
import { isPostgresMode, query, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

async function findActiveWardenIdsForHostel(hostelId) {
  if (!hostelId) return [];
  const today = new Date().toISOString().slice(0, 10);
  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT DISTINCT warden_id FROM warden_hostel_assignments
       WHERE hostel_id = $1 AND start_date <= $2::date AND end_date >= $2::date`,
      [hostelId, today]
    );
    return rows.map((r) => r.warden_id);
  }
  const ids = new Set();
  for (const a of memoryStore.wardenHostelAssignments.values()) {
    if (a.hostelId === hostelId && a.startDate <= today && a.endDate >= today) {
      ids.add(a.wardenId);
    }
  }
  return Array.from(ids);
}

async function notifyHostelWardens({ hostelId, type, title, body, data }) {
  const wardenIds = await findActiveWardenIdsForHostel(hostelId);
  for (const wardenId of wardenIds) {
    await notificationsRepository.createNotification({
      userId: wardenId,
      type,
      title,
      body,
      channel: 'both',
      data,
    });
    emitNotificationNew({ userId: wardenId, type, title, body, data });
  }
}

class ScansService {
  async processBatchSync({ guard, deviceId, items }) {
    const results = [];

    for (const item of items) {
      const clientScanId = item.clientScanId;
      const scannedAt = item.scannedAt ? new Date(item.scannedAt) : new Date();
      const gateName = item.gateName || 'Main Gate';

      // 1. Check idempotency first
      const already = await scansRepository.findByDeviceAndClientScanId(deviceId, clientScanId);
      if (already) {
        results.push({
          clientScanId,
          deduplicated: true,
          verdict: already.syncStatus === 'synced' ? 'ALLOW' : 'DENY',
          syncStatus: already.syncStatus,
          replayFlagged: already.replayFlagged,
          reason: already.replayFlagged ? 'ANTI_REPLAY_CONFLICT' : 'IDEMPOTENT_REPLAY',
          scan: already,
        });
        continue;
      }

      // 2. Decode & verify QR JWT (or lookup by qrJti)
      let decoded = null;
      let jwtError = null;
      if (item.gatepassJwt) {
        try {
          decoded = jwt.verify(item.gatepassJwt, env.QR_JWT_SECRET);
        } catch (err) {
          jwtError = err;
          decoded = jwt.decode(item.gatepassJwt);
        }
      }

      let pass = null;
      if (decoded?.sub) {
        pass = await gatepassRepository.findById(decoded.sub);
      } else if (item.qrJti || decoded?.jti) {
        pass = await gatepassRepository.findByQrJti(item.qrJti || decoded.jti);
      }

      if (!pass) {
        results.push({
          clientScanId,
          deduplicated: false,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: false,
          reason: jwtError ? 'INVALID_QR_SIGNATURE' : 'GATEPASS_NOT_FOUND',
          scan: null,
        });
        continue;
      }

      const student = await authRepository.findById(pass.studentId);

      // Invalid JWT signature on a real gatepass -> conflict log
      if (jwtError) {
        const rec = await scansRepository.recordScanAndTransitionAtomic({
          gatepassId: pass.id,
          studentId: pass.studentId,
          direction: item.direction,
          scannedAt,
          gateName,
          guardId: guard.id,
          mode: 'qr',
          deviceId,
          clientScanId,
          syncStatus: 'conflict',
          replayFlagged: false,
        });
        results.push({
          clientScanId,
          deduplicated: rec.deduplicated,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: false,
          reason: 'INVALID_OR_EXPIRED_QR_SIGNATURE',
          scan: rec.scan,
        });
        continue;
      }

      // 3. Check revocation, cancellation, and version currency (offline conflict detection)
      const tokenVersion = decoded?.version ?? 1;
      const tokenSecretVer = decoded?.qrSecretVersion ?? 1;
      const tokenJti = decoded?.jti ?? item.qrJti;

      const isRevokedOrCancelled = ['cancelled', 'rejected', 'expired', 'no_show'].includes(pass.status);
      const isStaleVersion =
        tokenVersion !== pass.version ||
        tokenSecretVer !== pass.qrSecretVersion ||
        (tokenJti && tokenJti !== pass.qrJti);

      if (isRevokedOrCancelled || isStaleVersion) {
        const reason = isRevokedOrCancelled
          ? `OFFLINE_CONFLICT_${pass.status.toUpperCase()}`
          : 'OFFLINE_CONFLICT_STALE_VERSION';

        const rec = await scansRepository.recordScanAndTransitionAtomic({
          gatepassId: pass.id,
          studentId: pass.studentId,
          direction: item.direction,
          scannedAt,
          gateName,
          guardId: guard.id,
          mode: 'qr',
          deviceId,
          clientScanId,
          syncStatus: 'conflict',
          replayFlagged: false,
        });

        await notifyHostelWardens({
          hostelId: pass.hostelId,
          type: 'scan.conflict',
          title: 'Offline GatePass Conflict Flagged',
          body: `${student?.fullName || 'Student'} (${student?.rollNumber || ''}) scanned with ${reason} at ${gateName}.`,
          data: { gatepassId: pass.id, scanId: rec.scan.id, reason },
        });

        emitScanResult({
          guardId: guard.id,
          hostelId: pass.hostelId,
          gatepassId: pass.id,
          verdict: 'DENY',
          student: student
            ? { id: student.id, fullName: student.fullName, rollNumber: student.rollNumber }
            : null,
        });

        results.push({
          clientScanId,
          deduplicated: rec.deduplicated,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: false,
          reason,
          scan: rec.scan,
        });
        continue;
      }

      // 4. Check validity time window
      const validUntil = pass.validUntil ? new Date(pass.validUntil) : null;
      const qrExpiresAt = pass.qrExpiresAt ? new Date(pass.qrExpiresAt) : null;
      if ((validUntil && scannedAt > validUntil) || (qrExpiresAt && scannedAt > qrExpiresAt)) {
        const rec = await scansRepository.recordScanAndTransitionAtomic({
          gatepassId: pass.id,
          studentId: pass.studentId,
          direction: item.direction,
          scannedAt,
          gateName,
          guardId: guard.id,
          mode: 'qr',
          deviceId,
          clientScanId,
          syncStatus: 'conflict',
          replayFlagged: false,
        });
        results.push({
          clientScanId,
          deduplicated: rec.deduplicated,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: false,
          reason: 'EXPIRED_WINDOW',
          scan: rec.scan,
        });
        continue;
      }

      // 5. Anti-replay check
      const alreadyScannedDir = await scansRepository.hasSyncedScanForDirection(pass.id, item.direction);
      const invalidReplayState =
        (item.direction === 'exit' && ['active', 'returned'].includes(pass.status)) ||
        (item.direction === 'entry' && pass.status === 'returned');

      if (alreadyScannedDir || invalidReplayState) {
        const rec = await scansRepository.recordScanAndTransitionAtomic({
          gatepassId: pass.id,
          studentId: pass.studentId,
          direction: item.direction,
          scannedAt,
          gateName,
          guardId: guard.id,
          mode: 'qr',
          deviceId,
          clientScanId,
          syncStatus: 'conflict',
          replayFlagged: true,
        });

        await notifyHostelWardens({
          hostelId: pass.hostelId,
          type: 'scan.replay',
          title: 'Anti-Replay Gate Scan Triggered',
          body: `Duplicate ${item.direction} scan blocked for ${student?.fullName || pass.studentId} at ${gateName}.`,
          data: { gatepassId: pass.id, scanId: rec.scan.id },
        });

        emitScanResult({
          guardId: guard.id,
          hostelId: pass.hostelId,
          gatepassId: pass.id,
          verdict: 'DENY',
          student: student
            ? { id: student.id, fullName: student.fullName, rollNumber: student.rollNumber }
            : null,
        });

        results.push({
          clientScanId,
          deduplicated: rec.deduplicated,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: true,
          reason: 'ANTI_REPLAY_CONFLICT',
          scan: rec.scan,
        });
        continue;
      }

      // 6. Valid transition: approved -> active (exit), active/extension_requested -> returned (entry)
      let nextStatus = null;
      let nextQrExpiresAt = null;
      if (item.direction === 'exit' && pass.status === 'approved') {
        nextStatus = 'active';
      } else if (
        item.direction === 'entry' &&
        ['active', 'extension_requested'].includes(pass.status)
      ) {
        nextStatus = 'returned';
        nextQrExpiresAt = new Date(scannedAt.getTime() + 60 * 60_000);
      }

      if (!nextStatus) {
        const rec = await scansRepository.recordScanAndTransitionAtomic({
          gatepassId: pass.id,
          studentId: pass.studentId,
          direction: item.direction,
          scannedAt,
          gateName,
          guardId: guard.id,
          mode: 'qr',
          deviceId,
          clientScanId,
          syncStatus: 'conflict',
          replayFlagged: false,
        });
        results.push({
          clientScanId,
          deduplicated: rec.deduplicated,
          verdict: 'DENY',
          syncStatus: 'conflict',
          replayFlagged: false,
          reason: `INVALID_TRANSITION_${pass.status.toUpperCase()}_${item.direction.toUpperCase()}`,
          scan: rec.scan,
        });
        continue;
      }

      const rec = await scansRepository.recordScanAndTransitionAtomic({
        gatepassId: pass.id,
        studentId: pass.studentId,
        direction: item.direction,
        scannedAt,
        gateName,
        guardId: guard.id,
        mode: 'qr',
        deviceId,
        clientScanId,
        syncStatus: 'synced',
        replayFlagged: false,
        nextGatepassStatus: nextStatus,
        qrExpiresAt: nextQrExpiresAt,
      });

      emitScanResult({
        guardId: guard.id,
        hostelId: pass.hostelId,
        gatepassId: pass.id,
        verdict: 'ALLOW',
        student: student
          ? {
              id: student.id,
              fullName: student.fullName,
              rollNumber: student.rollNumber,
              photoUrl: student.photoUrl,
            }
          : null,
      });

      results.push({
        clientScanId,
        deduplicated: rec.deduplicated,
        verdict: 'ALLOW',
        syncStatus: 'synced',
        replayFlagged: false,
        reason: item.direction === 'exit' ? 'EXIT_AUTHORIZED' : 'ENTRY_AUTHORIZED',
        nextGatepassStatus: nextStatus,
        scan: rec.scan,
      });
    }

    return {
      deviceId,
      processed: results.length,
      results,
    };
  }

  async lookupStudent(rollNumber) {
    const result = await scansRepository.lookupByRollNumber(rollNumber);
    if (!result) {
      throw new AppError(`No student found with roll number '${rollNumber}'`, 404);
    }
    return result;
  }

  async manualEntry({ guard, studentId, rollNumber, gatepassId, direction, gateName, manualReason, deviceId, clientScanId, req }) {
    let student = null;
    if (studentId) {
      student = await authRepository.findById(studentId);
    } else if (rollNumber) {
      const lookup = await scansRepository.lookupByRollNumber(rollNumber);
      student = lookup?.student || null;
    }
    if (!student) {
      throw new AppError('Student not found for manual entry', 404);
    }

    let nextGatepassStatus = null;
    let qrExpiresAt = null;
    const now = new Date();
    if (gatepassId) {
      const gp = await gatepassRepository.findById(gatepassId);
      if (!gp) throw new AppError('GatePass not found', 404);
      if (direction === 'exit' && gp.status === 'approved') {
        nextGatepassStatus = 'active';
      } else if (direction === 'entry' && ['active', 'extension_requested'].includes(gp.status)) {
        nextGatepassStatus = 'returned';
        qrExpiresAt = new Date(now.getTime() + 60 * 60_000);
      }
    }

    const finalClientScanId = clientScanId || `manual-${crypto.randomUUID()}`;
    const rec = await scansRepository.recordScanAndTransitionAtomic({
      gatepassId: gatepassId || null,
      studentId: student.id,
      direction,
      scannedAt: now,
      gateName: gateName || 'Main Gate',
      guardId: guard.id,
      mode: 'manual',
      deviceId: deviceId || 'guard-manual-console',
      clientScanId: finalClientScanId,
      syncStatus: 'synced',
      replayFlagged: false,
      manualReason,
      manualWardenNotified: true,
      nextGatepassStatus,
      qrExpiresAt,
    });

    await recordAuditLog({
      actor: guard,
      action: 'guard.manual_entry',
      entityType: 'scan',
      entityId: rec.scan.id,
      afterJson: {
        studentId: student.id,
        direction,
        gateName,
        manualReason,
        gatepassId: gatepassId || null,
      },
      isManualAction: true,
      req,
    });

    await notifyHostelWardens({
      hostelId: student.hostelId,
      type: 'guard.manual_entry',
      title: 'Manual Gate Entry Logged',
      body: `${guard.fullName} logged a manual ${direction} for ${student.fullName} (${student.rollNumber}): ${manualReason}`,
      data: { scanId: rec.scan.id, studentId: student.id, gatepassId: gatepassId || null },
    });

    emitScanResult({
      guardId: guard.id,
      hostelId: student.hostelId,
      gatepassId: gatepassId || null,
      verdict: 'ALLOW',
      student: { id: student.id, fullName: student.fullName, rollNumber: student.rollNumber },
    });

    return { scan: rec.scan, manualWardenNotified: true };
  }

  async getSyncStatus({ deviceId }) {
    return scansRepository.getSyncStatus({ deviceId });
  }
}

export const scansService = new ScansService();
export { ScansService };
