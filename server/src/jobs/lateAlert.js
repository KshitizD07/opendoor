import { isPostgresMode, query, memoryStore } from '../db/index.js';
import { emitAlertLate } from '../sockets/events.js';

/**
 * Every minute: Detect active GatePasses past approved_return_at + grace
 * with no entry scan yet, and emit alert:late to wardens + super_admin (no auto-action).
 */
export async function runLateAlertJob() {
  const now = new Date();
  let alertedCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT g.id, g.student_id, g.hostel_id, g.approved_return_at,
              COALESCE(g.extension_grace_minutes, wap.grace_minutes, 30) AS grace_minutes,
              u.full_name, u.roll_number
       FROM gatepasses g
       JOIN users u ON u.id = g.student_id
       LEFT JOIN warden_alert_prefs wap ON wap.warden_id = g.decided_by
       WHERE g.status IN ('active', 'extension_requested')
         AND g.approved_return_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM scans s
           WHERE s.gatepass_id = g.id AND s.direction = 'entry' AND s.sync_status = 'synced'
         )`
    );

    for (const row of rows) {
      const deadline = new Date(
        new Date(row.approved_return_at).getTime() + Number(row.grace_minutes) * 60_000
      );
      if (now > deadline) {
        const minutesLate = Math.max(1, Math.floor((now.getTime() - deadline.getTime()) / 60_000));
        emitAlertLate({
          hostelId: row.hostel_id,
          gatepassId: row.id,
          student: {
            id: row.student_id,
            fullName: row.full_name,
            rollNumber: row.roll_number,
          },
          minutesLate,
        });
        alertedCount += 1;
      }
    }
    return { alertedCount };
  }

  for (const g of memoryStore.gatepasses.values()) {
    if (!['active', 'extension_requested'].includes(g.status) || !g.approvedReturnAt) continue;

    const hasEntryScan = memoryStore.scans.some(
      (s) => s.gatepassId === g.id && s.direction === 'entry' && s.syncStatus === 'synced'
    );
    if (hasEntryScan) continue;

    const wardenPref = g.decidedBy ? memoryStore.wardenAlertPrefs.get(g.decidedBy) : null;
    const graceMin = g.extensionGraceMinutes ?? wardenPref?.graceMinutes ?? 30;
    const deadline = new Date(new Date(g.approvedReturnAt).getTime() + graceMin * 60_000);

    if (now > deadline) {
      const student = memoryStore.users.get(g.studentId);
      const minutesLate = Math.max(1, Math.floor((now.getTime() - deadline.getTime()) / 60_000));
      emitAlertLate({
        hostelId: g.hostelId,
        gatepassId: g.id,
        student: {
          id: g.studentId,
          fullName: student?.fullName || null,
          rollNumber: student?.rollNumber || null,
        },
        minutesLate,
      });
      alertedCount += 1;
    }
  }

  return { alertedCount };
}
