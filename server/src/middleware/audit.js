import { isPostgresMode, query, memoryStore } from '../db/index.js';
import logger from '../utils/logger.js';

/**
 * Record an immutable audit log entry.
 * Entries with isManualAction=true are never purged by retention jobs.
 */
export async function recordAuditLog({
  actor = null,
  action,
  entityType,
  entityId,
  beforeJson = null,
  afterJson = null,
  isManualAction = false,
  req = null,
}) {
  const actorId = actor?.id || null;
  const actorRole = actor?.role || null;
  const actorName = actor?.fullName || actor?.full_name || (actorId ? 'user' : 'system');
  const ipAddress = req?.ip || req?.socket?.remoteAddress || null;
  const userAgent = req?.headers?.['user-agent'] || null;

  try {
    if (isPostgresMode()) {
      const { rows } = await query(
        `INSERT INTO audit_logs (
           actor_id, actor_role, actor_name, action, entity_type, entity_id,
           before_json, after_json, is_manual_action, ip_address, user_agent
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          actorId,
          actorRole,
          actorName,
          action,
          entityType,
          String(entityId),
          beforeJson ? JSON.stringify(beforeJson) : null,
          afterJson ? JSON.stringify(afterJson) : null,
          Boolean(isManualAction),
          ipAddress,
          userAgent,
        ]
      );
      return rows[0];
    }

    const entry = {
      id: memoryStore._auditSeq++,
      actorId,
      actorRole,
      actorName,
      action,
      entityType,
      entityId: String(entityId),
      beforeJson: beforeJson ? structuredClone(beforeJson) : null,
      afterJson: afterJson ? structuredClone(afterJson) : null,
      isManualAction: Boolean(isManualAction),
      ipAddress,
      userAgent,
      createdAt: new Date(),
    };
    memoryStore.auditLogs.push(entry);
    return entry;
  } catch (err) {
    logger.error('Failed to write audit log:', err.message);
    return null;
  }
}

/**
 * Express middleware helper to automatically audit a route action after successful response.
 */
export function auditAction({ action, entityType, getEntityId, isManualAction = false }) {
  return (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const entityId = typeof getEntityId === 'function' ? getEntityId(req, res) : req.params?.id || 'batch';
        recordAuditLog({
          actor: req.user || null,
          action,
          entityType,
          entityId,
          afterJson: req.auditAfter || null,
          beforeJson: req.auditBefore || null,
          isManualAction,
          req,
        }).catch(() => {});
      }
    });
    next();
  };
}

export default recordAuditLog;
