import useAuth from '@/hooks/useAuth';
import AppShell from '@/components/layout/AppShell';

/**
 * RoleShell wraps authenticated/role workspaces inside the responsive AppShell.
 * Uses active authenticated user when logged in, or renders smoothly with a
 * clean demo user persona when offline/unauthenticated for live inspection.
 */
export default function RoleShell({ allowedRole = 'student', children }) {
  const { user, logout } = useAuth();

  const effectiveRole = user?.role ?? allowedRole;

  return (
    <AppShell
      variant="sidebar"
      role={effectiveRole}
      user={user}
      onLogout={user ? logout : undefined}
      darkSidebar={allowedRole === 'guard'}
    >
      {children}
    </AppShell>
  );
}
