import { isPostgresMode, query, memoryStore } from '../db/index.js';
import { emitGatepassRevoked } from '../sockets/events.js';

/**
 * Hourly: Hard-expire QR tokens on 'returned' gatepasses whose qr_expires_at (return + 60m) has passed.
 */
export async function runQrExpiryJob() {
  const now = new Date();
  let expiredQrCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `UPDATE gatepasses
       SET qr_secret_version = qr_secret_version + 1, updated_at = now()
       WHERE status = 'returned' AND qr_expires_at IS NOT NULL AND qr_expires_at < now()
         AND qr_secret_version = 1
       RETURNING id, hostel_id, qr_jti`
    );
    for (const r of rows) {
      emitGatepassRevoked({ gatepassId: r.id, hostelId: r.hostel_id, qrJti: r.qr_jti });
      expiredQrCount += 1;
    }
    return { expiredQrCount };
  }

  for (const g of memoryStore.gatepasses.values()) {
    if (
      g.status === 'returned' &&
      g.qrExpiresAt &&
      new Date(g.qrExpiresAt) < now &&
      !g._qrHardExpired
    ) {
      g.qrSecretVersion = (g.qrSecretVersion || 1) + 1;
      g._qrHardExpired = true;
      g.updatedAt = now;
      emitGatepassRevoked({ gatepassId: g.id, hostelId: g.hostelId, qrJti: g.qrJti });
      expiredQrCount += 1;
    }
  }

  return { expiredQrCount };
}
