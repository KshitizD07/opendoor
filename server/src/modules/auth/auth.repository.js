import crypto from 'node:crypto';
import { isPostgresMode, query, memoryStore } from '../../db/index.js';
import AppError from '../../utils/AppError.js';

function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    universityId: row.university_id,
    rollNumber: row.roll_number,
    email: row.email,
    phone: row.phone,
    fullName: row.full_name,
    passwordHash: row.password_hash,
    role: row.role,
    status: row.status,
    photoUrl: row.photo_url,
    gender: row.gender,
    hostelId: row.hostel_id,
    roomId: row.room_id,
    bedId: row.bed_id,
    tokenVersion: row.token_version ?? 1,
    totpSecret: row.totp_secret ?? null,
    totpEnabled: Boolean(row.totp_enabled),
    resetTokenHash: row.reset_token_hash ?? null,
    resetExpiresAt: row.reset_expires_at ?? null,
    departedAt: row.departed_at ?? null,
    purgeAfter: row.purge_after ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Auth & User Persistence Repository.
 * Supports PostgreSQL and in-memory parity store seamlessly.
 */
class AuthRepository {
  async findById(id) {
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
      return mapUserRow(rows[0]);
    }
    const user = memoryStore.users.get(id);
    return user ? { ...user } : null;
  }

  async findByEmail(email) {
    const normalizedEmail = email.toLowerCase();
    if (isPostgresMode()) {
      const { rows } = await query('SELECT * FROM users WHERE lower(email) = $1 LIMIT 1', [normalizedEmail]);
      return mapUserRow(rows[0]);
    }
    for (const user of memoryStore.users.values()) {
      if (user.email.toLowerCase() === normalizedEmail) {
        return { ...user };
      }
    }
    return null;
  }

  async findByRollNumber(universityId, rollNumber) {
    if (isPostgresMode()) {
      const { rows } = await query(
        'SELECT * FROM users WHERE university_id = $1 AND roll_number = $2 LIMIT 1',
        [universityId, rollNumber]
      );
      return mapUserRow(rows[0]);
    }
    for (const user of memoryStore.users.values()) {
      if (user.universityId === universityId && user.rollNumber === rollNumber) {
        return { ...user };
      }
    }
    return null;
  }

  async findByResetTokenHash(tokenHash) {
    if (isPostgresMode()) {
      const { rows } = await query(
        'SELECT * FROM users WHERE reset_token_hash = $1 AND reset_expires_at > now() LIMIT 1',
        [tokenHash]
      );
      return mapUserRow(rows[0]);
    }
    const now = new Date();
    for (const user of memoryStore.users.values()) {
      if (
        user.resetTokenHash === tokenHash &&
        user.resetExpiresAt &&
        new Date(user.resetExpiresAt) > now
      ) {
        return { ...user };
      }
    }
    return null;
  }

  async createUser(userData) {
    const id = userData.id || crypto.randomUUID();
    const normalizedEmail = userData.email.toLowerCase();

    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO users (
           id, university_id, roll_number, email, phone, full_name, password_hash,
           role, status, photo_url, gender, hostel_id, room_id, bed_id,
           token_version, totp_secret, totp_enabled
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         RETURNING *`,
        [
          id,
          userData.universityId,
          userData.rollNumber,
          normalizedEmail,
          userData.phone || null,
          userData.fullName,
          userData.passwordHash,
          userData.role || 'student',
          userData.status || 'pending_verification',
          userData.photoUrl || null,
          userData.gender || null,
          userData.hostelId || null,
          userData.roomId || null,
          userData.bedId || null,
          userData.tokenVersion ?? 1,
          userData.totpSecret || null,
          Boolean(userData.totpEnabled),
        ]
      );
      return mapUserRow(rows[0]);
    }

    for (const existing of memoryStore.users.values()) {
      if (existing.universityId === userData.universityId && existing.email === normalizedEmail) {
        throw new AppError('Email address is already in use', 409);
      }
      if (existing.universityId === userData.universityId && existing.rollNumber === userData.rollNumber) {
        throw new AppError('Roll number already registered for this university', 409);
      }
    }

    const now = new Date();
    const user = {
      id,
      universityId: userData.universityId,
      rollNumber: userData.rollNumber,
      email: normalizedEmail,
      fullName: userData.fullName,
      passwordHash: userData.passwordHash,
      role: userData.role || 'student',
      status: userData.status || 'pending_verification',
      phone: userData.phone || null,
      gender: userData.gender || null,
      photoUrl: userData.photoUrl || null,
      hostelId: userData.hostelId || null,
      roomId: userData.roomId || null,
      bedId: userData.bedId || null,
      tokenVersion: userData.tokenVersion ?? 1,
      totpSecret: userData.totpSecret || null,
      totpEnabled: Boolean(userData.totpEnabled),
      resetTokenHash: userData.resetTokenHash || null,
      resetExpiresAt: userData.resetExpiresAt || null,
      departedAt: userData.departedAt || null,
      purgeAfter: userData.purgeAfter || null,
      createdAt: now,
      updatedAt: now,
    };

    memoryStore.users.set(id, user);
    return { ...user };
  }

  async updateUser(id, updates) {
    if (isPostgresMode()) {
      const colMap = {
        fullName: 'full_name',
        phone: 'phone',
        gender: 'gender',
        photoUrl: 'photo_url',
        status: 'status',
        role: 'role',
        hostelId: 'hostel_id',
        roomId: 'room_id',
        bedId: 'bed_id',
        passwordHash: 'password_hash',
        tokenVersion: 'token_version',
        totpSecret: 'totp_secret',
        totpEnabled: 'totp_enabled',
        resetTokenHash: 'reset_token_hash',
        resetExpiresAt: 'reset_expires_at',
        departedAt: 'departed_at',
        purgeAfter: 'purge_after',
      };

      const setClauses = [];
      const values = [];
      let idx = 1;

      for (const [key, value] of Object.entries(updates)) {
        const col = colMap[key];
        if (col) {
          setClauses.push(`${col} = $${idx++}`);
          values.push(value);
        }
      }

      if (setClauses.length === 0) {
        return this.findById(id);
      }

      values.push(id);
      const { rows } = await query(
        `UPDATE users SET ${setClauses.join(', ')} WHERE id = $${idx} RETURNING *`,
        values
      );
      return mapUserRow(rows[0]);
    }

    const existing = memoryStore.users.get(id);
    if (!existing) return null;

    const updated = {
      ...existing,
      ...updates,
      updatedAt: new Date(),
    };
    memoryStore.users.set(id, updated);
    return { ...updated };
  }

  async saveRefreshToken({ tokenHash, userId, expiresAt, deviceId = null }) {
    if (isPostgresMode()) {
      await query(
        `INSERT INTO refresh_tokens (token_hash, user_id, expires_at, device_id)
         VALUES ($1, $2, $3, $4)`,
        [tokenHash, userId, expiresAt, deviceId]
      );
      return { tokenHash, userId, expiresAt, deviceId };
    }

    const record = {
      tokenHash,
      userId,
      expiresAt: new Date(expiresAt),
      deviceId,
      createdAt: new Date(),
    };
    memoryStore.refreshTokens.set(tokenHash, record);
    return { ...record };
  }

  async findRefreshToken(tokenHash) {
    if (isPostgresMode()) {
      const { rows } = await query(
        'SELECT * FROM refresh_tokens WHERE token_hash = $1 LIMIT 1',
        [tokenHash]
      );
      if (!rows[0]) return null;
      return {
        tokenHash: rows[0].token_hash,
        userId: rows[0].user_id,
        expiresAt: rows[0].expires_at,
        deviceId: rows[0].device_id,
        createdAt: rows[0].created_at,
      };
    }

    const record = memoryStore.refreshTokens.get(tokenHash);
    return record ? { ...record } : null;
  }

  async deleteRefreshToken(tokenHash) {
    if (isPostgresMode()) {
      await query('DELETE FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
      return true;
    }
    return memoryStore.refreshTokens.delete(tokenHash);
  }

  async deleteUserRefreshTokens(userId) {
    if (isPostgresMode()) {
      await query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
      return true;
    }
    for (const [key, val] of memoryStore.refreshTokens.entries()) {
      if (val.userId === userId) {
        memoryStore.refreshTokens.delete(key);
      }
    }
    return true;
  }
}

export const authRepository = new AuthRepository();
export { AuthRepository };
