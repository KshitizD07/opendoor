import crypto from 'node:crypto';
import { isPostgresMode, query, withTransaction, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapGatepass(g) {
  if (!g) return null;
  return {
    id: g.id,
    studentId: g.student_id ?? g.studentId,
    hostelId: g.hostel_id ?? g.hostelId,
    destination: g.destination ?? null,
    reason: g.reason,
    expectedExitAt: g.expected_exit_at ?? g.expectedExitAt,
    expectedReturnAt: g.expected_return_at ?? g.expectedReturnAt,
    approvedReturnAt: g.approved_return_at ?? g.approvedReturnAt ?? null,
    requestedReturnAt: g.requested_return_at ?? g.requestedReturnAt ?? null,
    status: g.status,
    decidedBy: g.decided_by ?? g.decidedBy ?? null,
    decidedAt: g.decided_at ?? g.decidedAt ?? null,
    decisionNote: g.decision_note ?? g.decisionNote ?? null,
    qrJti: g.qr_jti ?? g.qrJti,
    qrSecretVersion: g.qr_secret_version ?? g.qrSecretVersion ?? 1,
    validFrom: g.valid_from ?? g.validFrom ?? null,
    validUntil: g.valid_until ?? g.validUntil ?? null,
    qrExpiresAt: g.qr_expires_at ?? g.qrExpiresAt ?? null,
    extensionGraceMinutes: g.extension_grace_minutes ?? g.extensionGraceMinutes ?? null,
    version: g.version ?? 1,
    createdAt: g.created_at ?? g.createdAt,
    updatedAt: g.updated_at ?? g.updatedAt,
  };
}

class GatepassRepository {
  async isHoliday(dateStr, hostelId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT 1 FROM holidays
         WHERE date = $1::date AND (hostel_id = $2 OR hostel_id IS NULL)
         LIMIT 1`,
        [dateStr, hostelId]
      );
      return rows.length > 0;
    }

    for (const h of memoryStore.holidays.values()) {
      if (h.date === dateStr && (h.hostelId === hostelId || h.hostelId === null)) {
        return true;
      }
    }
    return false;
  }

  async getRuleForDayClass(hostelId, dayClass) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM gatepass_rules
         WHERE day_class = $1 AND (hostel_id = $2 OR hostel_id IS NULL)
         ORDER BY hostel_id NULLS LAST LIMIT 1`,
        [dayClass, hostelId]
      );
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        id: r.id,
        hostelId: r.hostel_id,
        dayClass: r.day_class,
        passFreeFrom: r.pass_free_from,
        passFreeTo: r.pass_free_to,
        updatedBy: r.updated_by,
        updatedAt: r.updated_at,
      };
    }

    let hostelOverride = null;
    let globalDefault = null;
    for (const r of memoryStore.gatepassRules.values()) {
      if (r.dayClass === dayClass) {
        if (r.hostelId === hostelId) hostelOverride = { ...r };
        else if (r.hostelId === null) globalDefault = { ...r };
      }
    }
    return hostelOverride || globalDefault;
  }

  async listRules() {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT gr.*, h.name AS hostel_name
         FROM gatepass_rules gr
         LEFT JOIN hostels h ON h.id = gr.hostel_id
         ORDER BY gr.hostel_id NULLS FIRST, gr.day_class ASC`
      );
      return rows.map((r) => ({
        id: r.id,
        hostelId: r.hostel_id,
        hostelName: r.hostel_name || 'Global Default',
        dayClass: r.day_class,
        passFreeFrom: r.pass_free_from,
        passFreeTo: r.pass_free_to,
        updatedAt: r.updated_at,
      }));
    }

    return Array.from(memoryStore.gatepassRules.values()).map((r) => ({
      ...r,
      hostelName: r.hostelId ? memoryStore.hostels.get(r.hostelId)?.name || null : 'Global Default',
    }));
  }

  async upsertRule({ hostelId = null, dayClass, passFreeFrom = null, passFreeTo = null, updatedBy }) {
    if (isPostgresMode()) {
      const existing = await query(
        `SELECT id FROM gatepass_rules
         WHERE day_class = $1 AND (hostel_id IS NOT DISTINCT FROM $2) LIMIT 1`,
        [dayClass, hostelId]
      );
      if (existing.rows[0]) {
        const { rows } = await query(
          `UPDATE gatepass_rules
           SET pass_free_from = $1, pass_free_to = $2, updated_by = $3, updated_at = now()
           WHERE id = $4 RETURNING *`,
          [passFreeFrom, passFreeTo, updatedBy, existing.rows[0].id]
        );
        return rows[0];
      }
      const { rows } = await query(
        `INSERT INTO gatepass_rules (hostel_id, day_class, pass_free_from, pass_free_to, updated_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [hostelId, dayClass, passFreeFrom, passFreeTo, updatedBy]
      );
      return rows[0];
    }

    let found = null;
    for (const r of memoryStore.gatepassRules.values()) {
      if (r.dayClass === dayClass && (r.hostelId ?? null) === (hostelId ?? null)) {
        found = r;
        break;
      }
    }
    if (found) {
      found.passFreeFrom = passFreeFrom;
      found.passFreeTo = passFreeTo;
      found.updatedBy = updatedBy;
      found.updatedAt = new Date();
      return { ...found };
    }
    const id = crypto.randomUUID();
    const created = {
      id,
      hostelId: hostelId ?? null,
      dayClass,
      passFreeFrom,
      passFreeTo,
      updatedBy,
      updatedAt: new Date(),
    };
    memoryStore.gatepassRules.set(id, created);
    return { ...created };
  }

  async upsertWardenAlertPrefs({ wardenId, graceMinutes, criteria = {} }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO warden_alert_prefs (warden_id, grace_minutes, criteria, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (warden_id) DO UPDATE
           SET grace_minutes = EXCLUDED.grace_minutes,
               criteria = EXCLUDED.criteria,
               updated_at = now()
         RETURNING *`,
        [wardenId, graceMinutes, JSON.stringify(criteria)]
      );
      return {
        wardenId: rows[0].warden_id,
        graceMinutes: rows[0].grace_minutes,
        criteria: rows[0].criteria,
        updatedAt: rows[0].updated_at,
      };
    }

    const prefs = {
      wardenId,
      graceMinutes,
      criteria,
      updatedAt: new Date(),
    };
    memoryStore.wardenAlertPrefs.set(wardenId, prefs);
    return { ...prefs };
  }

  async getWardenGraceMinutes(wardenId) {
    if (!wardenId) return 30;
    if (isPostgresMode()) {
      const { rows } = await query(
        'SELECT grace_minutes FROM warden_alert_prefs WHERE warden_id = $1 LIMIT 1',
        [wardenId]
      );
      return rows[0]?.grace_minutes ?? 30;
    }
    return memoryStore.wardenAlertPrefs.get(wardenId)?.graceMinutes ?? 30;
  }

  async createGatepass({ studentId, hostelId, destination, reason, expectedExitAt, expectedReturnAt }) {
    return withTransaction(async (tx) => {
      const now = new Date();

      if (tx.mode === 'postgres') {
        const { client } = tx;
        const liveCheck = await client.query(
          `SELECT id FROM gatepasses
           WHERE student_id = $1 AND status IN ('approved', 'active', 'extension_requested')
           LIMIT 1`,
          [studentId]
        );
        if (liveCheck.rows.length > 0) {
          throw new AppError('Student already has an active or approved GatePass', 409);
        }

        const { rows } = await client.query(
          `INSERT INTO gatepasses (
             student_id, hostel_id, destination, reason, expected_exit_at, expected_return_at, status
           ) VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING *`,
          [studentId, hostelId, destination || null, reason, expectedExitAt, expectedReturnAt]
        );
        return mapGatepass(rows[0]);
      }

      const { store } = tx;
      for (const g of store.gatepasses.values()) {
        if (
          g.studentId === studentId &&
          ['approved', 'active', 'extension_requested'].includes(g.status)
        ) {
          throw new AppError('Student already has an active or approved GatePass', 409);
        }
      }

      const id = crypto.randomUUID();
      const gp = {
        id,
        studentId,
        hostelId,
        destination: destination || null,
        reason,
        expectedExitAt: new Date(expectedExitAt),
        expectedReturnAt: new Date(expectedReturnAt),
        approvedReturnAt: null,
        requestedReturnAt: null,
        status: 'pending',
        decidedBy: null,
        decidedAt: null,
        decisionNote: null,
        qrJti: crypto.randomUUID(),
        qrSecretVersion: 1,
        validFrom: null,
        validUntil: null,
        qrExpiresAt: null,
        extensionGraceMinutes: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      store.gatepasses.set(id, gp);
      return mapGatepass(gp);
    });
  }

  async findById(id) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT g.*, u.full_name AS student_name, u.roll_number, h.name AS hostel_name
         FROM gatepasses g
         JOIN users u ON u.id = g.student_id
         JOIN hostels h ON h.id = g.hostel_id
         WHERE g.id = $1 LIMIT 1`,
        [id]
      );
      if (!rows[0]) return null;
      return {
        ...mapGatepass(rows[0]),
        studentName: rows[0].student_name,
        rollNumber: rows[0].roll_number,
        hostelName: rows[0].hostel_name,
      };
    }

    const gp = memoryStore.gatepasses.get(id);
    if (!gp) return null;
    const student = memoryStore.users.get(gp.studentId);
    const hostel = memoryStore.hostels.get(gp.hostelId);
    return {
      ...mapGatepass(gp),
      studentName: student?.fullName || null,
      rollNumber: student?.rollNumber || null,
      hostelName: hostel?.name || null,
    };
  }

  async findByQrJti(qrJti) {
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM gatepasses WHERE qr_jti = $1 LIMIT 1', [qrJti]);
      return mapGatepass(rows[0]);
    }
    for (const gp of memoryStore.gatepasses.values()) {
      if (gp.qrJti === qrJti) return mapGatepass(gp);
    }
    return null;
  }

  async listByStudent(studentId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT g.*, h.name AS hostel_name
         FROM gatepasses g
         JOIN hostels h ON h.id = g.hostel_id
         WHERE g.student_id = $1
         ORDER BY g.created_at DESC`,
        [studentId]
      );
      return rows.map((r) => ({ ...mapGatepass(r), hostelName: r.hostel_name }));
    }

    return Array.from(memoryStore.gatepasses.values())
      .filter((g) => g.studentId === studentId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((g) => ({
        ...mapGatepass(g),
        hostelName: memoryStore.hostels.get(g.hostelId)?.name || null,
      }));
  }

  async listQueue({ status, hostelId } = {}) {
    if (isPostgresMode()) {
      const params = [];
      const clauses = [];
      if (status) {
        params.push(status);
        clauses.push(`g.status = $${params.length}`);
      } else {
        clauses.push(`g.status IN ('pending', 'extension_requested')`);
      }
      if (hostelId) {
        params.push(hostelId);
        clauses.push(`g.hostel_id = $${params.length}`);
      }
      const { rows } = await query(
        `SELECT g.*, u.full_name AS student_name, u.roll_number, h.name AS hostel_name,
                r.room_number, bd.label AS bed_label
         FROM gatepasses g
         JOIN users u ON u.id = g.student_id
         JOIN hostels h ON h.id = g.hostel_id
         LEFT JOIN rooms r ON r.id = u.room_id
         LEFT JOIN beds bd ON bd.id = u.bed_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY g.created_at DESC`,
        params
      );
      return rows.map((r) => ({
        ...mapGatepass(r),
        studentName: r.student_name,
        rollNumber: r.roll_number,
        hostelName: r.hostel_name,
        bedCode: r.room_number && r.bed_label ? `${r.room_number}-${r.bed_label}` : null,
      }));
    }

    return Array.from(memoryStore.gatepasses.values())
      .filter((g) => {
        if (status && g.status !== status) return false;
        if (!status && !['pending', 'extension_requested'].includes(g.status)) return false;
        if (hostelId && g.hostelId !== hostelId) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((g) => {
        const student = memoryStore.users.get(g.studentId);
        const hostel = memoryStore.hostels.get(g.hostelId);
        const room = student?.roomId ? memoryStore.rooms.get(student.roomId) : null;
        const bed = student?.bedId ? memoryStore.beds.get(student.bedId) : null;
        return {
          ...mapGatepass(g),
          studentName: student?.fullName || null,
          rollNumber: student?.rollNumber || null,
          hostelName: hostel?.name || null,
          bedCode: room && bed ? `${room.roomNumber}-${bed.label}` : null,
        };
      });
  }

  async cancelGatepass({ id, studentId }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(`SELECT * FROM gatepasses WHERE id = $1 FOR UPDATE`, [id]);
        const gp = rows[0];
        if (!gp) throw new AppError('GatePass not found', 404);
        if (gp.student_id !== studentId) throw new AppError('Forbidden', 403);
        if (!['pending', 'approved'].includes(gp.status)) {
          throw new AppError(`Cannot cancel GatePass in status '${gp.status}'`, 409);
        }
        const upd = await client.query(
          `UPDATE gatepasses SET status = 'cancelled', updated_at = now() WHERE id = $1 RETURNING *`,
          [id]
        );
        return { previousStatus: gp.status, gatepass: mapGatepass(upd.rows[0]) };
      }

      const { store } = tx;
      const gp = store.gatepasses.get(id);
      if (!gp) throw new AppError('GatePass not found', 404);
      if (gp.studentId !== studentId) throw new AppError('Forbidden', 403);
      if (!['pending', 'approved'].includes(gp.status)) {
        throw new AppError(`Cannot cancel GatePass in status '${gp.status}'`, 409);
      }
      const previousStatus = gp.status;
      gp.status = 'cancelled';
      gp.updatedAt = now;
      return { previousStatus, gatepass: mapGatepass(gp) };
    });
  }

  async decideGatepass({ id, warden, decision, approvedReturnAt, note, graceMinutes = 30 }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(`SELECT * FROM gatepasses WHERE id = $1 FOR UPDATE`, [id]);
        const gp = rows[0];
        if (!gp) throw new AppError('GatePass not found', 404);
        if (gp.status !== 'pending') {
          throw new AppError(`GatePass is not pending (current: '${gp.status}')`, 409);
        }

        if (decision === 'reject') {
          const upd = await client.query(
            `UPDATE gatepasses
             SET status = 'rejected', decided_by = $1, decided_at = $2, decision_note = $3
             WHERE id = $4 RETURNING *`,
            [warden.id, now, note || null, id]
          );
          return mapGatepass(upd.rows[0]);
        }

        const liveCheck = await client.query(
          `SELECT id FROM gatepasses
           WHERE student_id = $1 AND id <> $2 AND status IN ('approved', 'active', 'extension_requested')
           LIMIT 1`,
          [gp.student_id, id]
        );
        if (liveCheck.rows.length > 0) {
          throw new AppError('Student already has another live GatePass', 409);
        }

        const finalReturn = approvedReturnAt ? new Date(approvedReturnAt) : new Date(gp.expected_return_at);
        const validUntil = new Date(finalReturn.getTime() + graceMinutes * 60_000);
        const upd = await client.query(
          `UPDATE gatepasses
           SET status = 'approved', decided_by = $1, decided_at = $2, decision_note = $3,
               approved_return_at = $4, valid_from = $2, valid_until = $5,
               extension_grace_minutes = $6, version = 1
           WHERE id = $7 RETURNING *`,
          [warden.id, now, note || null, finalReturn, validUntil, graceMinutes, id]
        );
        return mapGatepass(upd.rows[0]);
      }

      const { store } = tx;
      const gp = store.gatepasses.get(id);
      if (!gp) throw new AppError('GatePass not found', 404);
      if (gp.status !== 'pending') {
        throw new AppError(`GatePass is not pending (current: '${gp.status}')`, 409);
      }

      if (decision === 'reject') {
        gp.status = 'rejected';
        gp.decidedBy = warden.id;
        gp.decidedAt = now;
        gp.decisionNote = note || null;
        gp.updatedAt = now;
        return mapGatepass(gp);
      }

      for (const other of store.gatepasses.values()) {
        if (
          other.studentId === gp.studentId &&
          other.id !== id &&
          ['approved', 'active', 'extension_requested'].includes(other.status)
        ) {
          throw new AppError('Student already has another live GatePass', 409);
        }
      }

      const finalReturn = approvedReturnAt ? new Date(approvedReturnAt) : new Date(gp.expectedReturnAt);
      const validUntil = new Date(finalReturn.getTime() + graceMinutes * 60_000);
      gp.status = 'approved';
      gp.decidedBy = warden.id;
      gp.decidedAt = now;
      gp.decisionNote = note || null;
      gp.approvedReturnAt = finalReturn;
      gp.validFrom = now;
      gp.validUntil = validUntil;
      gp.extensionGraceMinutes = graceMinutes;
      gp.version = 1;
      gp.updatedAt = now;
      return mapGatepass(gp);
    });
  }

  async requestExtension({ id, studentId, newReturnAt, reason }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(`SELECT * FROM gatepasses WHERE id = $1 FOR UPDATE`, [id]);
        const gp = rows[0];
        if (!gp) throw new AppError('GatePass not found', 404);
        if (gp.student_id !== studentId) throw new AppError('Forbidden', 403);
        if (!['approved', 'active'].includes(gp.status)) {
          throw new AppError(`Cannot request extension in status '${gp.status}'`, 409);
        }

        const upd = await client.query(
          `UPDATE gatepasses
           SET status = 'extension_requested', requested_return_at = $1,
               decision_note = COALESCE($2, decision_note)
           WHERE id = $3 RETURNING *`,
          [new Date(newReturnAt), reason || null, id]
        );
        return mapGatepass(upd.rows[0]);
      }

      const { store } = tx;
      const gp = store.gatepasses.get(id);
      if (!gp) throw new AppError('GatePass not found', 404);
      if (gp.studentId !== studentId) throw new AppError('Forbidden', 403);
      if (!['approved', 'active'].includes(gp.status)) {
        throw new AppError(`Cannot request extension in status '${gp.status}'`, 409);
      }
      gp.status = 'extension_requested';
      gp.requestedReturnAt = new Date(newReturnAt);
      if (reason) gp.decisionNote = reason;
      gp.updatedAt = now;
      return mapGatepass(gp);
    });
  }

  async decideExtension({ id, warden, decision, newReturnAt, note }) {
    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const { rows } = await client.query(`SELECT * FROM gatepasses WHERE id = $1 FOR UPDATE`, [id]);
        const gp = rows[0];
        if (!gp) throw new AppError('GatePass not found', 404);
        if (gp.status !== 'extension_requested') {
          throw new AppError('GatePass has no pending extension request', 409);
        }

        const exitScan = await client.query(
          `SELECT 1 FROM scans WHERE gatepass_id = $1 AND direction = 'exit' AND sync_status = 'synced' LIMIT 1`,
          [id]
        );
        const restoredStatus = exitScan.rows.length > 0 ? 'active' : 'approved';

        if (decision === 'reject') {
          const upd = await client.query(
            `UPDATE gatepasses
             SET status = $1, decided_by = $2, decided_at = $3, decision_note = $4
             WHERE id = $5 RETURNING *`,
            [restoredStatus, warden.id, now, note || null, id]
          );
          return mapGatepass(upd.rows[0]);
        }

        const updatedReturn = new Date(newReturnAt || gp.requested_return_at || gp.approved_return_at);
        const grace = gp.extension_grace_minutes ?? 30;
        const validUntil = new Date(updatedReturn.getTime() + grace * 60_000);
        const upd = await client.query(
          `UPDATE gatepasses
           SET status = $1, approved_return_at = $2, valid_until = $3,
               version = version + 1, decided_by = $4, decided_at = $5, decision_note = $6
           WHERE id = $7 RETURNING *`,
          [restoredStatus, updatedReturn, validUntil, warden.id, now, note || null, id]
        );
        return mapGatepass(upd.rows[0]);
      }

      const { store } = tx;
      const gp = store.gatepasses.get(id);
      if (!gp) throw new AppError('GatePass not found', 404);
      if (gp.status !== 'extension_requested') {
        throw new AppError('GatePass has no pending extension request', 409);
      }

      const hasExit = store.scans.some(
        (s) => s.gatepassId === id && s.direction === 'exit' && s.syncStatus === 'synced'
      );
      const restoredStatus = hasExit ? 'active' : 'approved';

      if (decision === 'reject') {
        gp.status = restoredStatus;
        gp.decidedBy = warden.id;
        gp.decidedAt = now;
        gp.decisionNote = note || null;
        gp.updatedAt = now;
        return mapGatepass(gp);
      }

      const updatedReturn = new Date(newReturnAt || gp.requestedReturnAt || gp.approvedReturnAt);
      const grace = gp.extensionGraceMinutes ?? 30;
      gp.status = restoredStatus;
      gp.approvedReturnAt = updatedReturn;
      gp.validUntil = new Date(updatedReturn.getTime() + grace * 60_000);
      gp.version = (gp.version || 1) + 1;
      gp.decidedBy = warden.id;
      gp.decidedAt = now;
      gp.decisionNote = note || null;
      gp.updatedAt = now;
      return mapGatepass(gp);
    });
  }
}

export const gatepassRepository = new GatepassRepository();
export { GatepassRepository };
