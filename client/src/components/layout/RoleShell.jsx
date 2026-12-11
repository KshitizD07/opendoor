import { Link } from 'react-router-dom';
import useAuth from '@/hooks/useAuth';
import AppShell from '@/components/layout/AppShell';
import { Card, CardBody } from '@/components/ui/Card';
import { ShutterLoader } from '@/components/motion';
import { ROLE_REDIRECTS } from '@/lib/constants';

/**
 * RoleShell wraps role workspaces inside the unified topbar AppShell.
 * Enforces allowedRole for live authenticated sessions while preserving
 * explicit Demo Mode when unauthenticated or using a demo persona.
 */
export default function RoleShell({ allowedRole = 'student', children }) {
  const { user, loading, logout } = useAuth();

  const allowedList = Array.isArray(allowedRole) ? allowedRole : [allowedRole];
  const primaryRole = allowedList[0] ?? 'student';
  const isLiveUser = Boolean(user && !user.isDemo);
  const isDemoMode = !isLiveUser;

  if (loading && !user) {
    return (
      <AppShell portalMode role={primaryRole} isDemoMode={false}>
        <div className="od-workspace-pad" style={{ maxWidth: '520px', marginInline: 'auto', paddingTop: 'var(--space-12)' }}>
          <ShutterLoader label="Restoring campus session…" rows={3} />
        </div>
      </AppShell>
    );
  }

  if (isLiveUser) {
    const isAuthorized = allowedList.includes(user.role) || user.role === 'super_admin';

    if (!isAuthorized) {
      const homeHref = ROLE_REDIRECTS[user.role] ?? '/';
      return (
        <AppShell
          portalMode
          role={user.role}
          user={user}
          onLogout={logout}
          isDemoMode={false}
        >
          <div className="od-workspace-pad" style={{ maxWidth: '620px', marginInline: 'auto' }}>
            <Card>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
                <span style={{ fontSize: 'var(--text-body-sm)', fontWeight: 600, color: 'var(--state-danger-fg)' }}>
                  Access Restricted · {user.role.replace('_', ' ')}
                </span>

                <div>
                  <h1 className="od-heading-lg">This workspace requires {allowedList.map((r) => r.replace('_', ' ')).join(' or ')} access.</h1>
                  <p style={{ marginTop: 'var(--space-2)', color: 'var(--text-secondary)' }}>
                    You are currently signed in as <strong>{user.fullName}</strong> ({user.email}). Cross-role portal access is blocked for live sessions.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                  <Link to={homeHref} className="od-btn od-btn--primary od-btn--md">
                    Go to Your Workspace
                  </Link>
                  <Link to="/" className="od-btn od-btn--secondary od-btn--md">
                    Campus Overview
                  </Link>
                </div>
              </CardBody>
            </Card>
          </div>
        </AppShell>
      );
    }

    return (
      <AppShell
        portalMode
        role={user.role}
        user={user}
        onLogout={logout}
        isDemoMode={false}
      >
        {children}
      </AppShell>
    );
  }

  return (
    <AppShell
      portalMode
      role={primaryRole}
      user={user}
      onLogout={user ? logout : undefined}
      isDemoMode={isDemoMode}
    >
      {children}
    </AppShell>
  );
}
