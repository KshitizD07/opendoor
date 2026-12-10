// ============================================================
// API Endpoint Paths (CONTRACT/api.md)
// ============================================================
export const API = {
  AUTH: {
    LOGIN:           '/api/v1/auth/login',
    REGISTER:        '/api/v1/auth/register',
    REFRESH:         '/api/v1/auth/refresh',
    LOGOUT:          '/api/v1/auth/logout',
    MFA_VERIFY:      '/api/v1/auth/mfa/verify',
    FORGOT_PASSWORD: '/api/v1/auth/forgot-password',
    RESET_PASSWORD:  '/api/v1/auth/reset-password',
  },
  SYSTEM: {
    HEALTH: '/api/v1/health',
    PING:   '/api/v1/ping',
  },
  USERS: {
    PROFILE: '/api/v1/users/profile',
  },
  NOTIFICATIONS: {
    BASE:        '/api/v1/notifications',
    PREFERENCES: '/api/v1/notifications/preferences',
    MARK_READ:   (id) => `/api/v1/notifications/${id}/read`,
  },
  HOSTELS: {
    BASE: '/api/v1/hostels',
  },
  BEDS: {
    AVAILABILITY: '/api/v1/beds/availability',
  },
  BOOKINGS: {
    BASE:        '/api/v1/bookings',
    MINE:        '/api/v1/bookings/mine',
    ROUNDS:      '/api/v1/booking-rounds/current',
    EXTEND_LOCK: (id) => `/api/v1/bookings/${id}/extend-lock`,
    RELEASE:     (id) => `/api/v1/bookings/${id}`,
    CHANGE_BED:  (id) => `/api/v1/bookings/${id}/change-bed`,
    VACATE:      (id) => `/api/v1/bookings/${id}/vacate`,
    VERIFY:      (id) => `/api/v1/bookings/${id}/verify`,
    VACATE_APPROVE: (id) => `/api/v1/bookings/${id}/vacate-approve`,
  },
  GATEPASSES: {
    BASE:      '/api/v1/gatepasses',
    MINE:      '/api/v1/gatepasses/mine',
    QUEUE:     '/api/v1/gatepasses/queue',
    QR:        (id) => `/api/v1/gatepasses/${id}/qr`,
    CANCEL:    (id) => `/api/v1/gatepasses/${id}/cancel`,
    DECISION:  (id) => `/api/v1/gatepasses/${id}/decision`,
    EXTENSION: (id) => `/api/v1/gatepasses/${id}/extension`,
    EXTENSION_DECISION: (id) => `/api/v1/gatepasses/${id}/extension/decision`,
    RULES:     '/api/v1/gatepass-rules',
  },
  DUES: {
    BASE:    '/api/v1/dues',
    MINE:    '/api/v1/dues/mine',
    DISPUTE: (id) => `/api/v1/dues/${id}/dispute`,
    WAIVE:   (id) => `/api/v1/dues/${id}/waive`,
    DISPUTE_RESPOND: (id) => `/api/v1/dues/${id}/dispute/respond`,
  },
  PAYMENTS: {
    ORDER:  '/api/v1/payments/order',
    VERIFY: '/api/v1/payments/verify',
    MINE:   '/api/v1/payments/mine',
  },
  GUARD: {
    SCAN:         '/api/v1/guard/scan',
    LOOKUP:       (roll) => `/api/v1/guard/lookup/${encodeURIComponent(roll)}`,
    MANUAL_ENTRY: '/api/v1/guard/manual-entry',
    SYNC_STATUS:  '/api/v1/guard/sync-status',
  },
  WARDEN: {
    STUDENTS:         '/api/v1/warden/students',
    BOOKINGS_PENDING: '/api/v1/warden/bookings/pending',
    ALERT_PREFS:      '/api/v1/warden/alert-prefs',
  },
  CONVERSATIONS: {
    BASE:     '/api/v1/conversations',
    MESSAGES: (id) => `/api/v1/conversations/${id}/messages`,
  },
  ADMIN: {
    USERS_IMPORT:       '/api/v1/admin/users/import',
    USERS_PENDING:      '/api/v1/admin/users/pending',
    USER_APPROVE:       (id) => `/api/v1/admin/users/${id}/approve`,
    DUPLICATES:         '/api/v1/admin/duplicates',
    USERS_MERGE:        '/api/v1/admin/users/merge',
    USER_DELETE:        (id) => `/api/v1/admin/users/${id}`,
    BOOKING_ROUNDS:     '/api/v1/admin/booking-rounds',
    FEE_STRUCTURES:     '/api/v1/admin/fee-structures',
    WARDEN_ASSIGNMENTS: '/api/v1/admin/warden-assignments',
    AUDIT_LOGS:         '/api/v1/admin/audit-logs',
    EXPORT_SCANS:       '/api/v1/admin/export/scans',
    EXPORT_PAYMENTS:    '/api/v1/admin/export/payments',
    HOSTELS:            '/api/v1/admin/hostels',
    FLOORS:             '/api/v1/admin/floors',
    ROOMS:              '/api/v1/admin/rooms',
    BEDS:               '/api/v1/admin/beds',
    GATEPASS_RULES:     '/api/v1/admin/gatepass-rules',
    HOLIDAYS:           '/api/v1/admin/holidays',
  },
};

// ============================================================
// User Roles
// ============================================================
export const ROLES = {
  STUDENT:     'student',
  WARDEN:      'warden',
  GUARD:       'guard',
  SUPER_ADMIN: 'super_admin',
};

// ============================================================
// Role -> Default Redirect Path (CONTRACT/session-plan.md)
// ============================================================
export const ROLE_REDIRECTS = {
  student:     '/student/dashboard',
  warden:      '/warden/dashboard',
  guard:       '/guard/scanner',
  super_admin: '/admin/dashboard',
};

// ============================================================
// Status Label Maps
// ============================================================
export const USER_STATUS_LABELS = {
  pending_verification: 'Pending Verification',
  active:               'Active',
  suspended:            'Suspended',
  departed:             'Departed',
};

export const BOOKING_STATUS_LABELS = {
  available:          'Available',
  soft_locked:        'Held (10 min)',
  payment_pending:    'Payment Pending',
  pending_assignment: 'Awaiting Check-in',
  assigned:           'Assigned',
  released:           'Released',
  expired:            'Expired',
  cancelled:          'Cancelled',
};

export const GATEPASS_STATUS_LABELS = {
  pending:             'Pending Approval',
  approved:            'Approved',
  active:              'Out of Campus',
  returned:            'Returned',
  rejected:            'Rejected',
  expired:             'Expired',
  cancelled:           'Cancelled',
  no_show:             'No Show',
  extension_requested: 'Extension Requested',
};

// ============================================================
// Status -> Semantic Badge Variant (CONTRACT/design-tokens.md)
// ============================================================
export const STATUS_COLOR_MAP = {
  pending_verification: 'warning',
  active:               'info',
  suspended:            'danger',
  departed:             'neutral',
  available:            'neutral',
  soft_locked:          'warning',
  payment_pending:      'warning',
  pending_assignment:   'warning',
  assigned:             'success',
  released:             'neutral',
  expired:              'neutral',
  cancelled:            'neutral',
  pending:              'warning',
  approved:             'success',
  returned:             'success',
  paid:                 'success',
  verified:             'success',
  rejected:             'danger',
  no_show:              'danger',
  late_alert:           'danger',
  conflict:             'danger',
  extension_requested:  'warning',
  blocked:              'danger',
  waived:               'neutral',
};

// ============================================================
// Socket.io Event Names
// ============================================================
export const SOCKET_EVENTS = {
  BED_LOCK:            'bed:lock',
  BED_UNLOCK:          'bed:unlock',
  BED_ASSIGNED:        'bed:assigned',
  GRID_INVALIDATE:     'grid:invalidate',
  GRID_SUBSCRIBE:      'grid:subscribe',
  GRID_UNSUBSCRIBE:    'grid:unsubscribe',
  LOCK_COUNTDOWN:      'lock:countdown',
  GATEPASS_NEW:        'gatepass:new',
  GATEPASS_DECIDED:    'gatepass:decided',
  GATEPASS_REVOKED:    'gatepass:revoked',
  SCAN_RESULT:         'scan:result',
  ALERT_LATE:          'alert:late',
  EXTENSION_REQUESTED: 'extension:requested',
  EXTENSION_DECIDED:   'extension:decided',
  NOTIFICATION_NEW:    'notification:new',
  PAYMENT_STATUS:      'payment:status',
};

// ============================================================
// Responsive AppShell Navigation (per role)
// ============================================================
export const NAV_ITEMS = {
  student: [
    { label: 'Overview',        href: '/student/dashboard', icon: 'grid' },
    { label: 'Bed & Room Grid', href: '/student/beds',      icon: 'bed' },
    { label: 'GatePass Portal', href: '/student/gatepass',  icon: 'door' },
    { label: 'Profile',         href: '/profile/settings',  icon: 'settings' },
  ],
  warden: [
    { label: 'Warden Ops',      href: '/warden/dashboard',  icon: 'shield' },
    { label: 'Bed Grid View',   href: '/student/beds',      icon: 'bed' },
    { label: 'Profile',         href: '/profile/settings',  icon: 'settings' },
  ],
  guard: [
    { label: 'Gate Scanner',    href: '/guard/scanner',     icon: 'scan' },
    { label: 'Profile',         href: '/profile/settings',  icon: 'settings' },
  ],
  super_admin: [
    { label: 'Admin Console',   href: '/admin/dashboard',   icon: 'shield' },
    { label: 'Warden Ops',      href: '/warden/dashboard',  icon: 'shield' },
    { label: 'Bed Grid',        href: '/student/beds',      icon: 'bed' },
    { label: 'Gate Scanner',    href: '/guard/scanner',     icon: 'scan' },
    { label: 'Profile',         href: '/profile/settings',  icon: 'settings' },
  ],
};
