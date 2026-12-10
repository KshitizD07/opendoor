import { isPostgresMode, query, withTransaction, memoryStore } from '../db/index.js';

/**
 * Daily 02:00: Anonymize departed user profiles past 30-day retention window.
 * NEVER touches audit_logs where is_manual_action = true.
 */
export async function runPurgeJob() {
  const now = new Date();
  let purgedCount = 0;

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT id, user_id FROM purge_queue WHERE purged_at IS NULL AND purge_after <= now()`
    );
    for (const row of rows) {
      await withTransaction(async ({ client }) => {
        await client.query(
          `UPDATE users
           SET full_name = 'Purged Resident',
               email = $1,
               phone = NULL,
               photo_url = NULL,
               password_hash = 'purged',
               reset_token_hash = NULL,
               totp_secret = NULL
           WHERE id = $2`,
          [`purged_${row.user_id}@anonymized.local`, row.user_id]
        );
        await client.query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [row.user_id]);
        await client.query(
          `UPDATE purge_queue SET purged_at = now(), purged_by = 'system' WHERE id = $1`,
          [row.id]
        );
      });
      purgedCount += 1;
    }
    return { purgedCount };
  }

  for (const item of memoryStore.purgeQueue) {
    if (item.purgedAt || new Date(item.purgeAfter) > now) continue;
    const u = memoryStore.users.get(item.userId);
    if (u) {
      u.fullName = 'Purged Resident';
      u.email = `purged_${u.id}@anonymized.local`;
      u.phone = null;
      u.photoUrl = null;
      u.passwordHash = 'purged';
      u.resetTokenHash = null;
      u.totpSecret = null;
      u.updatedAt = now;
    }
    for (const [k, rt] of memoryStore.refreshTokens.entries()) {
      if (rt.userId === item.userId) memoryStore.refreshTokens.delete(k);
    }
    item.purgedAt = now;
    item.purgedBy = 'system';
    purgedCount += 1;
  }

  return { purgedCount };
}
