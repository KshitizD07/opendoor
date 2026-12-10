import AppError from '../utils/AppError.js';
import { isPostgresMode, query, memoryStore } from '../db/index.js';

/**
 * Check if a warden has an active assignment (start_date <= targetDate <= end_date)
 * for the specified hostel.
 */
export async function isWardenAssignedToHostel(wardenId, hostelId, targetDate = new Date()) {
  if (!wardenId || !hostelId) return false;
  const isoDate = targetDate.toISOString().slice(0, 10);

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT 1 FROM warden_hostel_assignments
       WHERE warden_id = $1 AND hostel_id = $2
         AND start_date <= $3::date AND end_date >= $3::date
       LIMIT 1`,
      [wardenId, hostelId, isoDate]
    );
    return rows.length > 0;
  }

  for (const a of memoryStore.wardenHostelAssignments.values()) {
    if (
      a.wardenId === wardenId &&
      a.hostelId === hostelId &&
      a.startDate <= isoDate &&
      a.endDate >= isoDate
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Return all hostel IDs currently assigned to a warden for today's date.
 */
export async function getWardenActiveHostelIds(wardenId, targetDate = new Date()) {
  if (!wardenId) return [];
  const isoDate = targetDate.toISOString().slice(0, 10);

  if (isPostgresMode()) {
    const { rows } = await query(
      `SELECT DISTINCT hostel_id FROM warden_hostel_assignments
       WHERE warden_id = $1 AND start_date <= $2::date AND end_date >= $2::date`,
      [wardenId, isoDate]
    );
    return rows.map((r) => r.hostel_id);
  }

  const ids = new Set();
  for (const a of memoryStore.wardenHostelAssignments.values()) {
    if (a.wardenId === wardenId && a.startDate <= isoDate && a.endDate >= isoDate) {
      ids.add(a.hostelId);
    }
  }
  return Array.from(ids);
}

/**
 * Enforce warden hostel assignment check; throws 403 if not actively assigned.
 */
export async function assertWardenHostelAccess(user, hostelId) {
  if (!user) {
    throw new AppError('Authentication required', 401);
  }
  if (user.role === 'super_admin') {
    return true;
  }
  if (user.role !== 'warden') {
    throw new AppError('Warden privileges required', 403);
  }
  const assigned = await isWardenAssignedToHostel(user.id, hostelId);
  if (!assigned) {
    throw new AppError('Forbidden: You do not have an active warden assignment for this hostel', 403);
  }
  return true;
}

const SCOPE_RULES = {
  restricted: {
    allowPendingVerification: true,
    roles: ['student', 'warden', 'guard', 'super_admin'],
  },
  'bookings:write': {
    allowPendingVerification: false,
    roles: ['student'],
  },
  'gatepass:approve': {
    allowPendingVerification: false,
    roles: ['warden'],
  },
  'scans:write': {
    allowPendingVerification: false,
    roles: ['guard'],
  },
  'admin:*': {
    allowPendingVerification: false,
    roles: ['super_admin'],
  },
};

/**
 * RBAC & Permission Scope Authorization Middleware.
 *
 * Usage:
 *   authorize('bookings:write')
 *   authorize('gatepass:approve')
 *   authorize('scans:write')
 *   authorize('admin:*')
 *   authorize(['warden', 'super_admin'])
 *   authorize('warden', 'super_admin')
 *   authorize('restricted')
 */
export function authorize(...args) {
  const tokens = args.flat().filter(Boolean);

  return async (req, res, next) => {
    try {
      const user = req.user;
      if (!user) {
        throw new AppError('Authentication required', 401);
      }

      if (user.status === 'suspended' || user.status === 'departed') {
        throw new AppError('Account is suspended or inactive', 403);
      }

      // Check if any token is a named scope rule
      const scopeToken = tokens.find((t) => Object.prototype.hasOwnProperty.call(SCOPE_RULES, t));

      if (scopeToken) {
        const rule = SCOPE_RULES[scopeToken];
        if (!rule.allowPendingVerification && user.status !== 'active') {
          throw new AppError('Account verification required for this action', 403);
        }
        if (!rule.roles.includes(user.role)) {
          throw new AppError('Forbidden: Insufficient permissions for this scope', 403);
        }

        // For gatepass:approve, if hostelId is known on params/body/query, validate active assignment
        if (scopeToken === 'gatepass:approve') {
          const hostelId = req.params?.hostelId || req.body?.hostelId || req.query?.hostelId;
          if (hostelId) {
            await assertWardenHostelAccess(user, hostelId);
          }
        }
        return next();
      }

      // Role list check: reject restricted/pending_verification unless 'restricted' explicitly included
      if (user.status !== 'active') {
        throw new AppError('Account verification required for this action', 403);
      }

      if (tokens.length > 0 && !tokens.includes(user.role)) {
        throw new AppError('Forbidden: Role not permitted for this resource', 403);
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export default authorize;
