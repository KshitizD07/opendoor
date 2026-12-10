import crypto from 'node:crypto';
import { isPostgresMode, query, memoryStore } from '../../db/index.js';

function mapDue(d) {
  if (!d) return null;
  return {
    id: d.id,
    studentId: d.student_id ?? d.studentId,
    type: d.type,
    description: d.description,
    amountPaise: Number(d.amount_paise ?? d.amountPaise),
    dueDate: d.due_date ?? d.dueDate ?? null,
    status: d.status,
    bookingId: d.booking_id ?? d.bookingId ?? null,
    createdBy: d.created_by ?? d.createdBy,
    disputeStatus: d.dispute_status ?? d.disputeStatus ?? null,
    disputeReason: d.dispute_reason ?? d.disputeReason ?? null,
    disputeResponse: d.dispute_response ?? d.disputeResponse ?? null,
    resolvedBy: d.resolved_by ?? d.resolvedBy ?? null,
    resolvedAt: d.resolved_at ?? d.resolvedAt ?? null,
    createdAt: d.created_at ?? d.createdAt,
    updatedAt: d.updated_at ?? d.updatedAt,
  };
}

class DuesRepository {
  async findById(id) {
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM dues WHERE id = $1 LIMIT 1', [id]);
      return mapDue(rows[0]);
    }
    const d = memoryStore.dues.get(id);
    return d ? mapDue(d) : null;
  }

  async listByStudent(studentId) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT * FROM dues WHERE student_id = $1 ORDER BY created_at DESC`,
        [studentId]
      );
      return rows.map(mapDue);
    }
    return Array.from(memoryStore.dues.values())
      .filter((d) => d.studentId === studentId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(mapDue);
  }

  async createDue({ studentId, type = 'fine', description, amountPaise, dueDate = null, bookingId = null, createdBy }) {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO dues (student_id, type, description, amount_paise, due_date, booking_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [studentId, type, description, amountPaise, dueDate, bookingId, createdBy]
      );
      return mapDue(rows[0]);
    }

    const now = new Date();
    const id = crypto.randomUUID();
    const due = {
      id,
      studentId,
      type,
      description,
      amountPaise,
      dueDate,
      status: 'pending',
      bookingId,
      createdBy,
      disputeStatus: null,
      disputeReason: null,
      disputeResponse: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.dues.set(id, due);
    return mapDue(due);
  }

  async updateDue(id, updates) {
    if (isPostgresMode()) {
      const colMap = {
        status: 'status',
        amountPaise: 'amount_paise',
        disputeStatus: 'dispute_status',
        disputeReason: 'dispute_reason',
        disputeResponse: 'dispute_response',
        resolvedBy: 'resolved_by',
        resolvedAt: 'resolved_at',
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
      vals.push(id);
      const { rows } = await query(
        `UPDATE dues SET ${sets.join(', ')} WHERE id = $${i} RETURNING *`,
        vals
      );
      return mapDue(rows[0]);
    }

    const d = memoryStore.dues.get(id);
    if (!d) return null;
    Object.assign(d, updates, { updatedAt: new Date() });
    return mapDue(d);
  }
}

export const duesRepository = new DuesRepository();
export { DuesRepository };
