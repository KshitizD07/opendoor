import { isPostgresMode, query, withTransaction, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapScan(s) {
  if (!s) return null;
  return {
    id: Number(s.id),
    gatepassId: s.gatepass_id ?? s.gatepassId ?? null,
    studentId: s.student_id ?? s.studentId,
    direction: s.direction,
    scannedAt: s.scanned_at ?? s.scannedAt,
    gateName: s.gate_name ?? s.gateName,
    guardId: s.guard_id ?? s.guardId,
    mode: s.mode,
    deviceId: s.device_id ?? s.deviceId,
    clientScanId: s.client_scan_id ?? s.clientScanId,
    syncStatus: s.sync_status ?? s.syncStatus,
    syncedAt: s.synced_at ?? s.syncedAt ?? null,
    replayFlagged: Boolean(s.replay_flagged ?? s.replayFlagged),
    manualReason: s.manual_reason ?? s.manualReason ?? null,
    manualWardenNotified: Boolean(s.manual_warden_notified ?? s.manualWardenNotified),
  };
}

class ScansRepository {
  async findByDeviceAndClientScanId(deviceId, clientScanId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM scans WHERE device_id = $1 AND client_scan_id = $2 LIMIT 1`,
        [deviceId, clientScanId]
      );
      return mapScan(rows[0]);
    }

    const found = memoryStore.scans.find(
      (s) => s.deviceId === deviceId && s.clientScanId === clientScanId
    );
    return mapScan(found);
  }

  async hasSyncedScanForDirection(gatepassId, direction) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT 1 FROM scans
         WHERE gatepass_id = $1 AND direction = $2 AND sync_status = 'synced'
         LIMIT 1`,
        [gatepassId, direction]
      );
      return rows.length > 0;
    }

    return memoryStore.scans.some(
      (s) => s.gatepassId === gatepassId && s.direction === direction && s.syncStatus === 'synced'
    );
  }

  async recordScanAndTransitionAtomic({
    gatepassId,
    studentId,
    direction,
    scannedAt,
    gateName,
    guardId,
    mode = 'qr',
    deviceId,
    clientScanId,
    syncStatus = 'synced',
    replayFlagged = false,
    manualReason = null,
    manualWardenNotified = false,
    nextGatepassStatus = null,
    qrExpiresAt = null,
  }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        // Idempotent check inside tx
        const existingRes = await client.query(
          `SELECT * FROM scans WHERE device_id = $1 AND client_scan_id = $2 LIMIT 1`,
          [deviceId, clientScanId]
        );
        if (existingRes.rows[0]) {
          return { deduplicated: true, scan: mapScan(existingRes.rows[0]) };
        }

        if (gatepassId && nextGatepassStatus) {
          await client.query(
            `UPDATE gatepasses
             SET status = $1, qr_expires_at = COALESCE($2, qr_expires_at), updated_at = now()
             WHERE id = $3`,
            [nextGatepassStatus, qrExpiresAt, gatepassId]
          );
        }

        const { rows } = await client.query(
          `INSERT INTO scans (
             gatepass_id, student_id, direction, scanned_at, gate_name, guard_id,
             mode, device_id, client_scan_id, sync_status, synced_at, replay_flagged,
             manual_reason, manual_warden_notified
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           RETURNING *`,
          [
            gatepassId,
            studentId,
            direction,
            scannedAt,
            gateName,
            guardId,
            mode,
            deviceId,
            clientScanId,
            syncStatus,
            now,
            replayFlagged,
            manualReason,
            manualWardenNotified,
          ]
        );
        return { deduplicated: false, scan: mapScan(rows[0]) };
      }

      const { store } = tx;
      const existing = store.scans.find(
        (s) => s.deviceId === deviceId && s.clientScanId === clientScanId
      );
      if (existing) {
        return { deduplicated: true, scan: mapScan(existing) };
      }

      if (gatepassId && nextGatepassStatus) {
        const gp = store.gatepasses.get(gatepassId);
        if (gp) {
          gp.status = nextGatepassStatus;
          if (qrExpiresAt) gp.qrExpiresAt = qrExpiresAt;
          gp.updatedAt = now;
        }
      }

      const scan = {
        id: store._scanSeq++,
        gatepassId,
        studentId,
        direction,
        scannedAt: new Date(scannedAt),
        gateName,
        guardId,
        mode,
        deviceId,
        clientScanId,
        syncStatus,
        syncedAt: now,
        replayFlagged: Boolean(replayFlagged),
        manualReason,
        manualWardenNotified: Boolean(manualWardenNotified),
      };
      store.scans.push(scan);
      return { deduplicated: false, scan: mapScan(scan) };
    });
  }

  async lookupByRollNumber(rollNumber) {
    const normalized = rollNumber.trim().toLowerCase();
    if (isPostgresMode()) {
      const { rows: userRows } = await query(
        `SELECT u.id, u.roll_number, u.full_name, u.email, u.phone, u.photo_url, u.status,
                u.hostel_id, h.name AS hostel_name, r.room_number, bd.label AS bed_label
         FROM users u
         LEFT JOIN hostels h ON h.id = u.hostel_id
         LEFT JOIN rooms r ON r.id = u.room_id
         LEFT JOIN beds bd ON bd.id = u.bed_id
         WHERE lower(u.roll_number) = $1 LIMIT 1`,
        [normalized]
      );
      if (!userRows[0]) return null;
      const u = userRows[0];

      const { rows: gpRows } = await query(
        `SELECT * FROM gatepasses WHERE student_id = $1 ORDER BY created_at DESC LIMIT 10`,
        [u.id]
      );
      const { rows: scanRows } = await query(
        `SELECT * FROM scans WHERE student_id = $1 ORDER BY scanned_at DESC LIMIT 10`,
        [u.id]
      );

      return {
        student: {
          id: u.id,
          rollNumber: u.roll_number,
          fullName: u.full_name,
          email: u.email,
          phone: u.phone,
          photoUrl: u.photo_url,
          status: u.status,
          hostelId: u.hostel_id,
          hostelName: u.hostel_name,
          roomNumber: u.room_number,
          bedCode: u.room_number && u.bed_label ? `${u.room_number}-${u.bed_label}` : null,
        },
        gatepasses: gpRows,
        recentScans: scanRows.map(mapScan),
      };
    }

    let foundUser = null;
    for (const u of memoryStore.users.values()) {
      if (u.rollNumber.toLowerCase() === normalized) {
        foundUser = u;
        break;
      }
    }
    if (!foundUser) return null;

    const hostel = foundUser.hostelId ? memoryStore.hostels.get(foundUser.hostelId) : null;
    const room = foundUser.roomId ? memoryStore.rooms.get(foundUser.roomId) : null;
    const bed = foundUser.bedId ? memoryStore.beds.get(foundUser.bedId) : null;

    const gatepasses = Array.from(memoryStore.gatepasses.values())
      .filter((g) => g.studentId === foundUser.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 10);

    const recentScans = memoryStore.scans
      .filter((s) => s.studentId === foundUser.id)
      .sort((a, b) => new Date(b.scannedAt) - new Date(a.scannedAt))
      .slice(0, 10)
      .map(mapScan);

    return {
      student: {
        id: foundUser.id,
        rollNumber: foundUser.rollNumber,
        fullName: foundUser.fullName,
        email: foundUser.email,
        phone: foundUser.phone,
        photoUrl: foundUser.photoUrl,
        status: foundUser.status,
        hostelId: foundUser.hostelId,
        hostelName: hostel?.name || null,
        roomNumber: room?.roomNumber || null,
        bedCode: room && bed ? `${room.roomNumber}-${bed.label}` : null,
      },
      gatepasses,
      recentScans,
    };
  }

  async getSyncStatus({ deviceId }) {
    if (isPostgresMode()) {
      const params = [];
      let filter = '';
      if (deviceId) {
        params.push(deviceId);
        filter = 'WHERE device_id = $1';
      }
      const { rows } = await query(
        `SELECT * FROM scans ${filter} ORDER BY synced_at DESC NULLS LAST, scanned_at DESC LIMIT 50`,
        params
      );
      const revRes = await query(
        `SELECT qr_jti, id, status, version FROM gatepasses
         WHERE status IN ('cancelled', 'rejected', 'expired') OR version > 1`
      );
      const scans = rows.map(mapScan);
      return {
        counts: {
          total: scans.length,
          synced: scans.filter((s) => s.syncStatus === 'synced').length,
          conflict: scans.filter((s) => s.syncStatus === 'conflict').length,
          pending: scans.filter((s) => s.syncStatus === 'pending').length,
        },
        recentScans: scans,
        revokedPasses: revRes.rows.map((r) => ({
          gatepassId: r.id,
          qrJti: r.qr_jti,
          status: r.status,
          version: r.version,
        })),
      };
    }

    const scans = memoryStore.scans
      .filter((s) => (!deviceId ? true : s.deviceId === deviceId))
      .sort((a, b) => new Date(b.syncedAt || b.scannedAt) - new Date(a.syncedAt || a.scannedAt))
      .slice(0, 50)
      .map(mapScan);

    const revokedPasses = Array.from(memoryStore.gatepasses.values())
      .filter((g) => ['cancelled', 'rejected', 'expired'].includes(g.status) || g.version > 1)
      .map((g) => ({
        gatepassId: g.id,
        qrJti: g.qrJti,
        status: g.status,
        version: g.version,
      }));

    return {
      counts: {
        total: scans.length,
        synced: scans.filter((s) => s.syncStatus === 'synced').length,
        conflict: scans.filter((s) => s.syncStatus === 'conflict').length,
        pending: scans.filter((s) => s.syncStatus === 'pending').length,
      },
      recentScans: scans,
      revokedPasses,
    };
  }
}

export const scansRepository = new ScansRepository();
export { ScansRepository };
