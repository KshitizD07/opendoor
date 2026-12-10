import crypto from 'node:crypto';
import { isPostgresMode, query, withTransaction, memoryStore, SEED_IDS } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

class AdminRepository {
  async listPendingUsers() {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT id, university_id, roll_number, email, phone, full_name, role, status, gender, created_at
         FROM users WHERE status = 'pending_verification' ORDER BY created_at DESC`
      );
      return rows.map((u) => ({
        id: u.id,
        universityId: u.university_id,
        rollNumber: u.roll_number,
        email: u.email,
        phone: u.phone,
        fullName: u.full_name,
        role: u.role,
        status: u.status,
        gender: u.gender,
        createdAt: u.created_at,
      }));
    }

    return Array.from(memoryStore.users.values())
      .filter((u) => u.status === 'pending_verification')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(({ passwordHash, totpSecret, resetTokenHash, resetExpiresAt, ...safe }) => safe);
  }

  async findPotentialDuplicates() {
    let allUsers = [];
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT id, university_id, roll_number, email, phone, full_name, role, status, created_at
         FROM users WHERE status <> 'departed' ORDER BY created_at ASC`
      );
      allUsers = rows.map((u) => ({
        id: u.id,
        universityId: u.university_id,
        rollNumber: u.roll_number,
        email: u.email,
        phone: u.phone,
        fullName: u.full_name,
        role: u.role,
        status: u.status,
        createdAt: u.created_at,
      }));
    } else {
      allUsers = Array.from(memoryStore.users.values())
        .filter((u) => u.status !== 'departed')
        .map(({ passwordHash, totpSecret, resetTokenHash, resetExpiresAt, ...safe }) => safe);
    }

    const clusters = [];
    const seenPairs = new Set();

    for (let i = 0; i < allUsers.length; i++) {
      for (let j = i + 1; j < allUsers.length; j++) {
        const a = allUsers[i];
        const b = allUsers[j];
        const samePhone = a.phone && b.phone && a.phone === b.phone;
        const sameName =
          a.fullName.trim().toLowerCase() === b.fullName.trim().toLowerCase() &&
          a.role === b.role;
        const sameRollNormalized =
          a.rollNumber.replace(/[^a-z0-9]/gi, '').toLowerCase() ===
          b.rollNumber.replace(/[^a-z0-9]/gi, '').toLowerCase();

        if (samePhone || sameName || sameRollNormalized) {
          const key = [a.id, b.id].sort().join(':');
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            clusters.push({
              reason: samePhone ? 'matching_phone' : sameRollNormalized ? 'similar_roll_number' : 'matching_name',
              primary: a,
              duplicate: b,
            });
          }
        }
      }
    }

    return clusters;
  }

  async mergeUsersAtomic({ sourceUserId, targetUserId }) {
    if (sourceUserId === targetUserId) {
      throw new AppError('sourceUserId and targetUserId must be different', 400);
    }

    return withTransaction(async (tx) => {
      const now = new Date();
      if (tx.mode === 'postgres') {
        const { client } = tx;
        const srcRes = await client.query(`SELECT * FROM users WHERE id = $1 FOR UPDATE`, [sourceUserId]);
        const tgtRes = await client.query(`SELECT * FROM users WHERE id = $1 FOR UPDATE`, [targetUserId]);
        const src = srcRes.rows[0];
        const tgt = tgtRes.rows[0];
        if (!src || !tgt) throw new AppError('Source or target user not found', 404);

        await client.query(`UPDATE bookings SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE payments SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE dues SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE gatepasses SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE scans SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE conversations SET student_id = $1 WHERE student_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE messages SET sender_id = $1 WHERE sender_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`UPDATE notifications SET user_id = $1 WHERE user_id = $2`, [targetUserId, sourceUserId]);
        await client.query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [sourceUserId]);

        await client.query(
          `UPDATE users
           SET status = 'departed', departed_at = now(), purge_after = now() + interval '30 days',
               email = $1, roll_number = $2, token_version = token_version + 1
           WHERE id = $3`,
          [`merged_${sourceUserId}@archived.local`, `MERGED-${sourceUserId.slice(0, 8)}`, sourceUserId]
        );

        return { sourceUserId, targetUserId, mergedAt: now };
      }

      const { store } = tx;
      const src = store.users.get(sourceUserId);
      const tgt = store.users.get(targetUserId);
      if (!src || !tgt) throw new AppError('Source or target user not found', 404);

      for (const b of store.bookings.values()) {
        if (b.studentId === sourceUserId) b.studentId = targetUserId;
      }
      for (const p of store.payments.values()) {
        if (p.studentId === sourceUserId) p.studentId = targetUserId;
      }
      for (const d of store.dues.values()) {
        if (d.studentId === sourceUserId) d.studentId = targetUserId;
      }
      for (const g of store.gatepasses.values()) {
        if (g.studentId === sourceUserId) g.studentId = targetUserId;
      }
      for (const s of store.scans) {
        if (s.studentId === sourceUserId) s.studentId = targetUserId;
      }
      for (const c of store.conversations.values()) {
        if (c.studentId === sourceUserId) c.studentId = targetUserId;
      }
      for (const m of store.messages) {
        if (m.senderId === sourceUserId) m.senderId = targetUserId;
      }
      for (const n of store.notifications) {
        if (n.userId === sourceUserId) n.userId = targetUserId;
      }
      for (const [k, rt] of store.refreshTokens.entries()) {
        if (rt.userId === sourceUserId) store.refreshTokens.delete(k);
      }

      if (!tgt.phone && src.phone) tgt.phone = src.phone;
      if (!tgt.hostelId && src.hostelId) {
        tgt.hostelId = src.hostelId;
        tgt.roomId = src.roomId;
        tgt.bedId = src.bedId;
      }

      src.status = 'departed';
      src.departedAt = now;
      src.purgeAfter = new Date(now.getTime() + 30 * 86_400_000);
      src.email = `merged_${sourceUserId}@archived.local`;
      src.rollNumber = `MERGED-${sourceUserId.slice(0, 8)}`;
      src.tokenVersion = (src.tokenVersion || 1) + 1;
      src.updatedAt = now;

      return { sourceUserId, targetUserId, mergedAt: now };
    });
  }

  async deleteOrDepartUser(userId) {
    const now = new Date();
    const purgeAfter = new Date(now.getTime() + 30 * 86_400_000);
    if (isPostgresMode()) {
      const { rows } = await query(
        `UPDATE users
         SET status = 'departed', departed_at = $1, purge_after = $2, token_version = token_version + 1
         WHERE id = $3 RETURNING id, email, roll_number, status, departed_at, purge_after`,
        [now, purgeAfter, userId]
      );
      if (!rows[0]) return null;
      await query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [userId]);
      await query(`INSERT INTO purge_queue (user_id, purge_after) VALUES ($1, $2)`, [
        userId,
        purgeAfter,
      ]);
      return rows[0];
    }

    const user = memoryStore.users.get(userId);
    if (!user) return null;
    user.status = 'departed';
    user.departedAt = now;
    user.purgeAfter = purgeAfter;
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    user.updatedAt = now;
    for (const [k, rt] of memoryStore.refreshTokens.entries()) {
      if (rt.userId === userId) memoryStore.refreshTokens.delete(k);
    }
    memoryStore.purgeQueue.push({
      id: memoryStore._purgeSeq++,
      userId,
      purgeAfter,
      purgedAt: null,
      purgedBy: 'system',
    });
    return {
      id: user.id,
      email: user.email,
      rollNumber: user.rollNumber,
      status: user.status,
      departedAt: user.departedAt,
      purgeAfter: user.purgeAfter,
    };
  }

  async listBookingRounds() {
    if (isPostgresMode()) {
      const { rows } = await query(`SELECT * FROM booking_rounds ORDER BY starts_at DESC`);
      return rows;
    }
    return Array.from(memoryStore.bookingRounds.values()).sort(
      (a, b) => new Date(b.startsAt) - new Date(a.startsAt)
    );
  }

  async createBookingRound({
    type,
    name,
    startsAt,
    endsAt,
    verificationDeadline,
    collectPayment,
    isPaymentStepRequired,
    createdBy,
  }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO booking_rounds (
           type, name, starts_at, ends_at, verification_deadline,
           collect_payment, is_payment_step_required, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [
          type,
          name,
          startsAt,
          endsAt,
          verificationDeadline,
          collectPayment,
          isPaymentStepRequired,
          createdBy,
        ]
      );
      return rows[0];
    }

    const id = crypto.randomUUID();
    const round = {
      id,
      type,
      name,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      verificationDeadline: new Date(verificationDeadline),
      collectPayment,
      isPaymentStepRequired,
      createdBy,
      createdAt: new Date(),
    };
    memoryStore.bookingRounds.set(id, round);
    return { ...round };
  }

  async listFeeStructures() {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT fs.*, h.name AS hostel_name, br.name AS round_name
         FROM fee_structures fs
         JOIN hostels h ON h.id = fs.hostel_id
         JOIN booking_rounds br ON br.id = fs.round_id`
      );
      return rows;
    }
    return Array.from(memoryStore.feeStructures.values()).map((fs) => ({
      ...fs,
      hostelName: memoryStore.hostels.get(fs.hostelId)?.name || null,
      roundName: memoryStore.bookingRounds.get(fs.roundId)?.name || null,
    }));
  }

  async upsertFeeStructure({ roundId, hostelId, roomType, amountPaise }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO fee_structures (round_id, hostel_id, room_type, amount_paise)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (round_id, hostel_id, room_type) DO UPDATE SET amount_paise = EXCLUDED.amount_paise
         RETURNING *`,
        [roundId, hostelId, roomType, amountPaise]
      );
      return rows[0];
    }

    for (const fs of memoryStore.feeStructures.values()) {
      if (fs.roundId === roundId && fs.hostelId === hostelId && fs.roomType === roomType) {
        fs.amountPaise = amountPaise;
        return { ...fs };
      }
    }
    const id = crypto.randomUUID();
    const item = { id, roundId, hostelId, roomType, amountPaise };
    memoryStore.feeStructures.set(id, item);
    return { ...item };
  }

  async listWardenAssignments() {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT wha.*, u.full_name AS warden_name, h.name AS hostel_name
         FROM warden_hostel_assignments wha
         JOIN users u ON u.id = wha.warden_id
         JOIN hostels h ON h.id = wha.hostel_id
         ORDER BY wha.start_date DESC`
      );
      return rows;
    }
    return Array.from(memoryStore.wardenHostelAssignments.values()).map((a) => ({
      ...a,
      wardenName: memoryStore.users.get(a.wardenId)?.fullName || null,
      hostelName: memoryStore.hostels.get(a.hostelId)?.name || null,
    }));
  }

  async createWardenAssignment({ wardenId, hostelId, startDate, endDate, isActing, assignedBy }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO warden_hostel_assignments (warden_id, hostel_id, start_date, end_date, is_acting, assigned_by)
         VALUES ($1,$2,$3::date,$4::date,$5,$6) RETURNING *`,
        [wardenId, hostelId, startDate, endDate, isActing, assignedBy]
      );
      return rows[0];
    }

    const id = crypto.randomUUID();
    const record = {
      id,
      wardenId,
      hostelId,
      startDate,
      endDate,
      isActing: Boolean(isActing),
      assignedBy,
      createdAt: new Date(),
    };
    memoryStore.wardenHostelAssignments.set(id, record);
    return { ...record };
  }

  async listAuditLogs({ entityType, entityId, isManualAction, limit = 100 } = {}) {
    if (isPostgresMode()) {
      const params = [];
      const clauses = [];
      if (entityType) {
        params.push(entityType);
        clauses.push(`entity_type = $${params.length}`);
      }
      if (entityId) {
        params.push(entityId);
        clauses.push(`entity_id = $${params.length}`);
      }
      if (isManualAction !== undefined) {
        params.push(Boolean(isManualAction));
        clauses.push(`is_manual_action = $${params.length}`);
      }
      params.push(limit);
      const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const { rows } = await query(
        `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT $${params.length}`,
        params
      );
      return rows.map((r) => ({
        id: Number(r.id),
        actorId: r.actor_id,
        actorRole: r.actor_role,
        actorName: r.actor_name,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        beforeJson: r.before_json,
        afterJson: r.after_json,
        isManualAction: r.is_manual_action,
        ipAddress: r.ip_address,
        userAgent: r.user_agent,
        createdAt: r.created_at,
      }));
    }

    return memoryStore.auditLogs
      .filter((a) => {
        if (entityType && a.entityType !== entityType) return false;
        if (entityId && a.entityId !== String(entityId)) return false;
        if (isManualAction !== undefined && a.isManualAction !== Boolean(isManualAction)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit);
  }

  async listScansForExport({ hostelId, from, to } = {}) {
    if (isPostgresMode()) {
      const params = [];
      const clauses = [];
      if (hostelId) {
        params.push(hostelId);
        clauses.push(`u.hostel_id = $${params.length}`);
      }
      if (from) {
        params.push(from);
        clauses.push(`s.scanned_at >= $${params.length}`);
      }
      if (to) {
        params.push(to);
        clauses.push(`s.scanned_at <= $${params.length}`);
      }
      const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const { rows } = await query(
        `SELECT s.*, u.roll_number, u.full_name AS student_name, g.full_name AS guard_name
         FROM scans s
         JOIN users u ON u.id = s.student_id
         JOIN users g ON g.id = s.guard_id
         ${where}
         ORDER BY s.scanned_at DESC`,
        params
      );
      return rows;
    }

    return memoryStore.scans
      .filter((s) => {
        const student = memoryStore.users.get(s.studentId);
        if (hostelId && student?.hostelId !== hostelId) return false;
        if (from && new Date(s.scannedAt) < new Date(from)) return false;
        if (to && new Date(s.scannedAt) > new Date(to)) return false;
        return true;
      })
      .map((s) => {
        const student = memoryStore.users.get(s.studentId);
        const guard = memoryStore.users.get(s.guardId);
        return {
          ...s,
          roll_number: student?.rollNumber || '',
          student_name: student?.fullName || '',
          guard_name: guard?.fullName || '',
        };
      });
  }

  async listPaymentsForExport({ status } = {}) {
    if (isPostgresMode()) {
      const params = [];
      let where = '';
      if (status) {
        params.push(status);
        where = 'WHERE p.status = $1';
      }
      const { rows } = await query(
        `SELECT p.*, u.roll_number, u.full_name AS student_name, u.email
         FROM payments p
         JOIN users u ON u.id = p.student_id
         ${where}
         ORDER BY p.created_at DESC`,
        params
      );
      return rows;
    }

    return Array.from(memoryStore.payments.values())
      .filter((p) => (!status ? true : p.status === status))
      .map((p) => {
        const student = memoryStore.users.get(p.studentId);
        return {
          ...p,
          roll_number: student?.rollNumber || '',
          student_name: student?.fullName || '',
          email: student?.email || '',
        };
      });
  }

  // Inventory CRUD
  async createHostel({ universityId = SEED_IDS.UNIVERSITY_ID, name, type, address = null }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO hostels (university_id, name, type, address) VALUES ($1,$2,$3,$4) RETURNING *`,
        [universityId, name, type, address]
      );
      return rows[0];
    }
    const id = crypto.randomUUID();
    const h = { id, universityId, name, type, address, createdAt: new Date() };
    memoryStore.hostels.set(id, h);
    return { ...h };
  }

  async updateHostel(id, updates) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `UPDATE hostels SET name = COALESCE($1, name), type = COALESCE($2, type), address = COALESCE($3, address)
         WHERE id = $4 RETURNING *`,
        [updates.name || null, updates.type || null, updates.address ?? null, id]
      );
      return rows[0] || null;
    }
    const h = memoryStore.hostels.get(id);
    if (!h) return null;
    Object.assign(h, updates);
    return { ...h };
  }

  async deleteHostel(id) {
    if (isPostgresMode()) {
      const { rowCount } = await query(`DELETE FROM hostels WHERE id = $1`, [id]);
      return rowCount > 0;
    }
    return memoryStore.hostels.delete(id);
  }

  async createFloor({ hostelId, floorNumber }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO floors (hostel_id, floor_number) VALUES ($1,$2) RETURNING *`,
        [hostelId, floorNumber]
      );
      return rows[0];
    }
    const id = crypto.randomUUID();
    const f = { id, hostelId, floorNumber };
    memoryStore.floors.set(id, f);
    return { ...f };
  }

  async deleteFloor(id) {
    if (isPostgresMode()) {
      const { rowCount } = await query(`DELETE FROM floors WHERE id = $1`, [id]);
      return rowCount > 0;
    }
    return memoryStore.floors.delete(id);
  }

  async createRoom({ floorId, hostelId, roomNumber, type }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO rooms (floor_id, hostel_id, room_number, type) VALUES ($1,$2,$3,$4) RETURNING *`,
        [floorId, hostelId, roomNumber, type]
      );
      return rows[0];
    }
    const id = crypto.randomUUID();
    const r = { id, floorId, hostelId, roomNumber, type, createdAt: new Date() };
    memoryStore.rooms.set(id, r);
    return { ...r };
  }

  async deleteRoom(id) {
    if (isPostgresMode()) {
      const { rowCount } = await query(`DELETE FROM rooms WHERE id = $1`, [id]);
      return rowCount > 0;
    }
    return memoryStore.rooms.delete(id);
  }

  async createBed({ roomId, hostelId, label, status = 'available' }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO beds (room_id, hostel_id, label, status) VALUES ($1,$2,$3,$4) RETURNING *`,
        [roomId, hostelId, label, status]
      );
      return rows[0];
    }
    const id = crypto.randomUUID();
    const b = { id, roomId, hostelId, label, status, currentBookingId: null, updatedAt: new Date() };
    memoryStore.beds.set(id, b);
    return { ...b };
  }

  async updateBedStatus(id, status) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `UPDATE beds SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [status, id]
      );
      return rows[0] || null;
    }
    const b = memoryStore.beds.get(id);
    if (!b) return null;
    b.status = status;
    b.updatedAt = new Date();
    return { ...b };
  }

  async deleteBed(id) {
    if (isPostgresMode()) {
      const { rowCount } = await query(`DELETE FROM beds WHERE id = $1`, [id]);
      return rowCount > 0;
    }
    return memoryStore.beds.delete(id);
  }

  async listHolidays() {
    if (isPostgresMode()) {
      const { rows } = await query(`SELECT * FROM holidays ORDER BY date ASC`);
      return rows;
    }
    return Array.from(memoryStore.holidays.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  async createHoliday({ date, name, hostelId = null, createdBy }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO holidays (date, name, hostel_id, created_by) VALUES ($1::date,$2,$3,$4) RETURNING *`,
        [date, name, hostelId, createdBy]
      );
      return rows[0];
    }
    const id = crypto.randomUUID();
    const h = { id, date, name, hostelId, createdBy };
    memoryStore.holidays.set(id, h);
    return { ...h };
  }

  async deleteHoliday(id) {
    if (isPostgresMode()) {
      const { rowCount } = await query(`DELETE FROM holidays WHERE id = $1`, [id]);
      return rowCount > 0;
    }
    return memoryStore.holidays.delete(id);
  }
}

export const adminRepository = new AdminRepository();
export { AdminRepository };
