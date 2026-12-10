import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import useAuth from '@/hooks/useAuth';
import AppShell from '@/components/layout/AppShell';
import { Card, CardBody } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Spinner from '@/components/ui/Spinner';
import { ROLE_REDIRECTS } from '@/lib/constants';

/**
 * RoleShell wraps role workspaces inside the responsive AppShell.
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
      <AppShell variant="sidebar" role={primaryRole} isDemoMode={false} darkSidebar={primaryRole === 'guard'}>
        <div
          className="od-workspace-pad"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh' }}
        >
          <Spinner size="lg" />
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
          variant="sidebar"
          role={user.role}
          user={user}
          onLogout={logout}
          isDemoMode={false}
          darkSidebar={user.role === 'guard'}
        >
          <div className="od-workspace-pad" style={{ maxWidth: '620px', marginInline: 'auto' }}>
            <Card>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <Badge variant="danger" size="sm">
                    <ShieldAlert size={13} aria-hidden="true" />
                    Access Restricted
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    Role: {user.role.replace('_', ' ')}
                  </Badge>
                </div>

                <div>
                  <h1 className="od-heading-lg">This workspace requires {allowedList.map((r) => r.replace('_', ' ')).join(' or ')} access.</h1>
                  <p style={{ marginTop: 'var(--space-2)', color: 'var(--text-secondary)' }}>
                    You are currently signed in as <strong>{user.fullName}</strong> ({user.email}). Cross-role portal access is blocked for live sessions.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                  <Link to={homeHref} className="od-btn od-btn--primary od-btn--md">
                    Go to Your Workspace
                    <ArrowRight size={15} aria-hidden="true" />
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
        variant="sidebar"
        role={user.role}
        user={user}
        onLogout={logout}
        isDemoMode={false}
        darkSidebar={primaryRole === 'guard'}
      >
        {children}
      </AppShell>
    );
  }

  return (
    <AppShell
      variant="sidebar"
      role={primaryRole}
      user={user}
      onLogout={user ? logout : undefined}
      isDemoMode={isDemoMode}
      darkSidebar={primaryRole === 'guard'}
    >
      {children}
    </AppShell>
  );
}
