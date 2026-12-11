import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { DoorSwingPanel } from '@/components/motion';
import { cn } from '@/lib/cn';
import { NAV_ITEMS, ROLE_REDIRECTS } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Avatar from '@/components/ui/Avatar';

const SHOWCASE_NAV = [
  { label: 'Overview', href: '/' },
  { label: 'Bed Grid', href: '/student/beds' },
  { label: 'GatePass', href: '/student/gatepass' },
];

const STAFF_NAV = [
  { label: 'Warden Ops', href: '/warden/dashboard', roles: ['warden', 'super_admin'] },
  { label: 'Gate Scanner', href: '/guard/scanner', roles: ['guard', 'super_admin'] },
];

const ROLE_DISPLAY = {
  student: 'Student',
  warden: 'Warden',
  guard: 'Guard',
  super_admin: 'Super Admin',
};

const DEMO_WORKSPACES = [
  { role: 'student', label: 'Student Workspace', href: '/student/dashboard' },
  { role: 'warden', label: 'Warden Desk', href: '/warden/dashboard' },
  { role: 'guard', label: 'Guard Scanner', href: '/guard/scanner' },
  { role: 'super_admin', label: 'Admin Console', href: '/admin/dashboard' },
];

/**
 * Unified 3-Zone Topbar Application Shell (Mercury / Stripe workspace pattern).
 * Shared across the landing page and all role portals with responsive mobile drawer.
 */
export default function AppShell({
  role = 'student',
  portalMode = false,
  navItems,
  user,
  onLogout,
  isDemoMode = false,
  headerActions,
  darkTopbar = false,
  children,
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isLiveAuthenticated = Boolean(user && !user.isDemo);
  const visibleStaffNav = STAFF_NAV.filter(
    (item) => !isLiveAuthenticated || item.roles.includes(user.role)
  );

  const resolvedNav =
    navItems ??
    (portalMode
      ? NAV_ITEMS[role] ?? NAV_ITEMS.student
      : SHOWCASE_NAV);

  const defaultUser =
    role === 'warden'
      ? { fullName: 'Dr. Sunita Sharma', rollNumber: 'WDN-NIL-01' }
      : role === 'guard'
        ? { fullName: 'Rajesh Verma', rollNumber: 'SEC-MAIN-04' }
        : role === 'super_admin'
          ? { fullName: 'Campus Admin', rollNumber: 'ADM-01' }
          : { fullName: 'Aarav Mehta', rollNumber: '2026CS0412' };

  const activeUser = user ?? defaultUser;

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const isLinkActive = (href) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div
      className={cn('od-shell', darkTopbar && 'od-dark-stage')}
      style={darkTopbar ? { backgroundColor: 'var(--bg-stage)', color: 'var(--text-inverse)' } : undefined}
    >
      <a href="#main-content" className="od-skip-link">
        Skip to main content
      </a>

      <header
        className="od-topbar"
        style={
          darkTopbar
            ? {
                backgroundColor: 'rgba(11, 14, 17, 0.94)',
                borderBottomColor: 'var(--border-dark-hairline)',
              }
            : undefined
        }
      >
        <div className="od-container od-topbar-inner">
          {/* Zone 1: Brand + Role/Workspace Switcher */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0 }}>
            <button
              type="button"
              className="od-menu-toggle"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              style={
                darkTopbar
                  ? {
                      backgroundColor: 'var(--bg-stage-elevated)',
                      borderColor: 'var(--border-dark-hairline)',
                      color: 'var(--text-inverse)',
                    }
                  : undefined
              }
            >
              <Menu size={18} />
            </button>
            <Logo size="md" theme={darkTopbar ? 'dark' : 'light'} href="/" />

            {portalMode && (
              <>
                <span
                  aria-hidden="true"
                  className="od-topbar-divider"
                />
                {isDemoMode ? (
                  <label className="od-portal-switcher-wrap">
                    <span className="od-sr-only">Switch demo workspace</span>
                    <select
                      aria-label="Switch demo workspace"
                      className="od-portal-switcher"
                      value={role}
                      onChange={(e) => {
                        const targetRole = e.target.value;
                        navigate(ROLE_REDIRECTS[targetRole] ?? '/student/dashboard');
                      }}
                    >
                      {DEMO_WORKSPACES.map((w) => (
                        <option key={w.role} value={w.role}>
                          {w.label} (Demo)
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="od-portal-role-label">
                    {ROLE_DISPLAY[role] ?? 'Portal'}
                  </span>
                )}
              </>
            )}
          </div>

          {/* Zone 2: Center Pill Navigation */}
          <nav aria-label="Primary navigation" className="od-topbar-links">
            {resolvedNav.map((item) => {
              const active = isLinkActive(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn('od-topbar-link', active && 'od-topbar-link--active')}
                >
                  {active && (
                    <motion.span
                      layoutId="od-nav-pill"
                      className="od-topbar-pill-bg"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    />
                  )}
                  {item.label}
                </Link>
              );
            })}
            {!portalMode && !navItems && visibleStaffNav.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  style={{
                    width: '1px',
                    height: '16px',
                    backgroundColor: darkTopbar ? 'rgba(245, 240, 230, 0.16)' : 'var(--border-hairline)',
                    marginInline: '4px',
                  }}
                />
                {visibleStaffNav.map((item) => {
                  const active = isLinkActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={cn('od-topbar-link', active && 'od-topbar-link--active')}
                    >
                      {active && (
                        <motion.span
                          layoutId="od-nav-pill"
                          className="od-topbar-pill-bg"
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                        />
                      )}
                      {item.label}
                    </Link>
                  );
                })}
              </>
            )}
          </nav>

          {/* Zone 3: Right User Account & Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            {headerActions ? (
              headerActions
            ) : portalMode ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <Link
                  to="/profile/settings"
                  className="od-topbar-user"
                  title={activeUser.email ?? activeUser.rollNumber ?? activeUser.fullName}
                >
                  <Avatar name={activeUser.fullName} size="sm" />
                  <span className="od-topbar-username">{activeUser.fullName}</span>
                </Link>
                {onLogout ? (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="od-btn od-btn--ghost od-btn--xs"
                  >
                    Sign out
                  </button>
                ) : (
                  <Link to="/login" className="od-btn od-btn--secondary od-btn--xs">
                    Sign in
                  </Link>
                )}
              </div>
            ) : (
              <>
                <Link to="/login" className="od-btn od-btn--ghost od-btn--sm">
                  Sign In
                </Link>
                <Link to="/student/beds" className="od-btn od-btn--primary od-btn--sm">
                  Explore Beds
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Responsive Mobile Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            key="topbar-drawer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="od-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            onClick={() => setDrawerOpen(false)}
          >
            <DoorSwingPanel
              hinge="left"
              className="od-drawer-panel"
              onClick={(e) => e.stopPropagation()}
              style={
                darkTopbar
                  ? {
                      backgroundColor: 'var(--bg-stage-elevated)',
                      borderRightColor: 'var(--border-dark-hairline)',
                      color: 'var(--text-inverse)',
                    }
                  : undefined
              }
            >
              <div
                className="od-sidebar-brand"
                style={darkTopbar ? { borderBottomColor: 'var(--border-dark-hairline)' } : undefined}
              >
                <Logo size="sm" theme={darkTopbar ? 'dark' : 'light'} href="/" />
                <button
                  type="button"
                  className="od-btn od-btn--ghost od-btn--xs"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="od-sidebar-nav" aria-label="Mobile primary navigation">
                {resolvedNav.map((item) => {
                  const active = isLinkActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={cn('od-nav-link', active && 'od-nav-link--active')}
                      style={
                        darkTopbar
                          ? {
                              color: active ? 'var(--brand-purple-hover)' : 'var(--text-inverse-muted)',
                              backgroundColor: active ? 'rgba(168, 85, 247, 0.16)' : undefined,
                              borderLeftColor: active ? 'var(--brand-purple)' : undefined,
                            }
                          : undefined
                      }
                    >
                      {item.label}
                    </Link>
                  );
                })}

                {!portalMode && !navItems && visibleStaffNav.length > 0 && (
                  <div
                    style={{
                      marginTop: 'var(--space-3)',
                      paddingTop: 'var(--space-3)',
                      borderTop: `1px solid ${darkTopbar ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
                    }}
                  >
                    {visibleStaffNav.map((item) => {
                      const active = isLinkActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          to={item.href}
                          className={cn('od-nav-link', active && 'od-nav-link--active')}
                          style={
                            darkTopbar
                              ? {
                                  color: active ? 'var(--brand-purple-hover)' : 'var(--text-inverse-muted)',
                                  backgroundColor: active ? 'rgba(168, 85, 247, 0.16)' : undefined,
                                  borderLeftColor: active ? 'var(--brand-purple)' : undefined,
                                }
                              : undefined
                          }
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}

                {portalMode && isDemoMode && (
                  <div
                    style={{
                      marginTop: 'var(--space-4)',
                      paddingTop: 'var(--space-4)',
                      borderTop: '1px solid var(--border-hairline)',
                    }}
                  >
                    <p style={{ padding: '4px 12px 6px', fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                      Demo Workspaces
                    </p>
                    {DEMO_WORKSPACES.map((w) => (
                      <Link key={w.role} to={w.href} className="od-nav-link">
                        {w.label}
                      </Link>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 'var(--space-4)',
                    borderTop: `1px solid ${darkTopbar ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  {onLogout ? (
                    <button type="button" onClick={onLogout} className="od-btn od-btn--secondary od-btn--sm od-btn--full">
                      Sign out
                    </button>
                  ) : (
                    <>
                      <Link to="/login" className="od-btn od-btn--secondary od-btn--sm od-btn--full">
                        Sign In
                      </Link>
                      <Link to="/register" className="od-btn od-btn--primary od-btn--sm od-btn--full">
                        Student Registration
                      </Link>
                    </>
                  )}
                </div>
              </nav>
            </DoorSwingPanel>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="main-content" className="od-shell-main">
        {children}
      </main>
    </div>
  );
}
