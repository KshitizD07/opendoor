import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { DoorSwingPanel } from '@/components/motion';
import {
  LayoutGrid,
  BedDouble,
  DoorOpen,
  ShieldCheck,
  ScanLine,
  Settings,
  Menu,
  X,
  LogOut,
  ArrowRightLeft,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { NAV_ITEMS } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Badge from '@/components/ui/Badge';
import Avatar from '@/components/ui/Avatar';

const ICON_MAP = {
  grid: LayoutGrid,
  bed: BedDouble,
  door: DoorOpen,
  shield: ShieldCheck,
  scan: ScanLine,
  settings: Settings,
};

const SHOWCASE_NAV = [
  { label: 'Overview', href: '/' },
  { label: 'Bed Grid', href: '/student/beds' },
  { label: 'GatePass', href: '/student/gatepass' },
];

const STAFF_NAV = [
  { label: 'Warden Ops', href: '/warden/dashboard', roles: ['warden', 'super_admin'] },
  { label: 'Guard HUD', href: '/guard/scanner', roles: ['guard', 'super_admin'] },
];

/**
 * Responsive application shell supporting:
 *  - variant="sidebar": Portal layout with left architectural rail on desktop (>=1024px)
 *    and sticky mobile top bar + accessible slide-over drawer on mobile/tablet.
 *  - variant="topbar": Editorial / full-width top navigation bar with responsive mobile drawer.
 */
export default function AppShell({
  variant = 'sidebar',
  role = 'student',
  navItems,
  user,
  onLogout,
  isDemoMode = false,
  headerActions,
  darkTopbar = false,
  darkSidebar = false,
  children,
}) {
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isLiveAuthenticated = Boolean(user && !user.isDemo);
  const visibleStaffNav = STAFF_NAV.filter(
    (item) => !isLiveAuthenticated || item.roles.includes(user.role)
  );

  const resolvedNav =
    navItems ??
    (variant === 'topbar'
      ? [...SHOWCASE_NAV, ...visibleStaffNav]
      : NAV_ITEMS[role] ?? NAV_ITEMS.student);

  // Close drawer on route change and Escape key
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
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

  if (variant === 'topbar') {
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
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
            </div>

            <nav aria-label="Primary navigation" className="od-topbar-links">
              {(navItems ?? SHOWCASE_NAV).map((item) => {
                const active = isLinkActive(item.href);
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={cn('od-topbar-link', active && 'od-topbar-link--active')}
                    style={
                      darkTopbar
                        ? {
                            color: active ? 'var(--brand-purple-hover)' : 'var(--text-inverse-muted)',
                            borderBottomColor: active ? 'var(--brand-purple)' : 'transparent',
                          }
                        : undefined
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
              {!navItems && visibleStaffNav.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '1px',
                      height: '16px',
                      backgroundColor: darkTopbar ? 'var(--border-dark-hairline)' : 'var(--border-hairline)',
                      marginInline: 'var(--space-2)',
                    }}
                  />
                  <span
                    className="od-label-caps"
                    style={{
                      fontSize: '10px',
                      color: darkTopbar ? 'var(--text-inverse-muted)' : 'var(--text-muted)',
                      marginRight: 'var(--space-1)',
                    }}
                  >
                    Staff
                  </span>
                  {visibleStaffNav.map((item) => {
                    const active = isLinkActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        to={item.href}
                        className={cn('od-topbar-link', active && 'od-topbar-link--active')}
                        style={
                          darkTopbar
                            ? {
                                color: active ? 'var(--brand-purple-hover)' : 'var(--text-inverse-muted)',
                                borderBottomColor: active ? 'var(--brand-purple)' : 'transparent',
                              }
                            : undefined
                        }
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </>
              )}
            </nav>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              {headerActions ?? (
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
                  <p
                    className="od-label-caps"
                    style={{
                      padding: '4px 12px 6px',
                      color: darkTopbar ? 'var(--text-inverse-muted)' : undefined,
                    }}
                  >
                    Campus Showcase
                  </p>
                  {(navItems ?? SHOWCASE_NAV).map((item) => {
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
                  {!navItems && visibleStaffNav.length > 0 && (
                    <div
                      style={{
                        marginTop: 'var(--space-3)',
                        paddingTop: 'var(--space-3)',
                        borderTop: `1px solid ${darkTopbar ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
                      }}
                    >
                      <p
                        className="od-label-caps"
                        style={{
                          padding: '4px 12px 6px',
                          color: darkTopbar ? 'var(--text-inverse-muted)' : undefined,
                        }}
                      >
                        Staff Terminals
                      </p>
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
                  <div
                    style={{
                      marginTop: 'var(--space-4)',
                      paddingTop: 'var(--space-4)',
                      borderTop: `1px solid ${darkTopbar ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <Link to="/login" className="od-btn od-btn--secondary od-btn--sm od-btn--full">
                      Sign In
                    </Link>
                    <Link to="/register" className="od-btn od-btn--primary od-btn--sm od-btn--full">
                      Student Registration
                    </Link>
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

  // Sidebar Portal Layout
  const roleLabel =
    role === 'warden'
      ? 'Warden Portal'
      : role === 'guard'
        ? 'Guard Terminal'
        : role === 'super_admin'
          ? 'Admin Portal'
          : 'Student Portal';

  const defaultUser =
    role === 'warden'
      ? { fullName: 'Dr. Sunita Sharma', rollNumber: 'WDN-NIL-01' }
      : role === 'guard'
        ? { fullName: 'Rajesh Verma', rollNumber: 'SEC-MAIN-04' }
        : { fullName: 'Aarav Mehta', rollNumber: '2026CS0412' };

  const activeUser = user ?? defaultUser;

  const renderSidebarBody = () => (
    <>
      <div className="od-sidebar-brand">
        <Logo size="sm" theme={darkSidebar ? 'dark' : 'light'} href="/" />
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {isDemoMode && (
            <Badge variant="warning" size="sm">
              Demo
            </Badge>
          )}
          <Badge variant={darkSidebar ? 'purple' : 'primary'} size="sm">
            {role.replace('_', ' ')}
          </Badge>
        </div>
      </div>

      <nav className="od-sidebar-nav" aria-label={`${roleLabel} navigation`}>
        <p className="od-label-caps" style={{ padding: '4px 12px 8px' }}>
          {roleLabel}
        </p>
        {resolvedNav.map(({ label, href, icon }) => {
          const Icon = ICON_MAP[icon];
          const active = isLinkActive(href);
          return (
            <Link
              key={href}
              to={href}
              className={cn('od-nav-link', active && 'od-nav-link--active')}
            >
              {Icon && <Icon size={16} strokeWidth={1.9} aria-hidden="true" />}
              <span>{label}</span>
            </Link>
          );
        })}

        {isDemoMode && (
          <div
            style={{
              marginTop: 'auto',
              paddingTop: 'var(--space-4)',
              borderTop: '1px solid var(--border-hairline)',
            }}
          >
            <p className="od-label-caps" style={{ padding: '4px 12px 6px' }}>
              Demo Workspaces
            </p>
            <Link to="/student/dashboard" className="od-nav-link" style={{ fontSize: 'var(--text-body-sm)' }}>
              <ArrowRightLeft size={14} aria-hidden="true" />
              <span>Student Portal</span>
            </Link>
            <Link to="/warden/dashboard" className="od-nav-link" style={{ fontSize: 'var(--text-body-sm)' }}>
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Warden Ops</span>
            </Link>
            <Link to="/guard/scanner" className="od-nav-link" style={{ fontSize: 'var(--text-body-sm)' }}>
              <ScanLine size={14} aria-hidden="true" />
              <span>Guard Scanner</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="od-sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0 }}>
          <Avatar name={activeUser.fullName} size="sm" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <p
              style={{
                fontSize: 'var(--text-body-sm)',
                fontWeight: 600,
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeUser.fullName}
            </p>
            <p
              className="od-mono"
              style={{
                fontSize: '11px',
                color: 'var(--text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeUser.rollNumber ?? activeUser.email ?? 'Campus Account'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Link to="/" className="od-btn od-btn--secondary od-btn--xs" style={{ flex: 1 }}>
            Landing
          </Link>
          {onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="od-btn od-btn--ghost od-btn--xs"
              style={{ flex: 1 }}
            >
              <LogOut size={13} aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <Link to="/login" className="od-btn od-btn--ghost od-btn--xs" style={{ flex: 1 }}>
              Sign in
            </Link>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className={cn('od-shell-sidebar-layout', darkSidebar && 'od-shell-sidebar--dark')}>
      <a href="#main-content" className="od-skip-link">
        Skip to main content
      </a>

      {/* Desktop Left Rail */}
      <aside className="od-sidebar" aria-label="Workspace sidebar">
        {renderSidebarBody()}
      </aside>

      {/* Main Column */}
      <div className="od-shell-main">
        {/* Mobile Sticky Bar */}
        <header className="od-mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="od-menu-toggle"
              aria-label="Open workspace menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} />
            </button>
            <Logo size="sm" theme={darkSidebar ? 'dark' : 'light'} href="/" />
          </div>
          <Badge variant={darkSidebar ? 'purple' : 'primary'} size="sm">
            {roleLabel}
          </Badge>
        </header>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              key="sidebar-drawer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="od-drawer-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="Workspace navigation"
              onClick={() => setDrawerOpen(false)}
            >
              <DoorSwingPanel
                hinge="left"
                className="od-drawer-panel"
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 12px', borderBottom: '1px solid var(--border-hairline)' }}>
                  <button
                    type="button"
                    className="od-btn od-btn--ghost od-btn--xs"
                    aria-label="Close workspace menu"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <X size={16} /> Close
                  </button>
                </div>
                {renderSidebarBody()}
              </DoorSwingPanel>
            </motion.div>
          )}
        </AnimatePresence>

        <main id="main-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {children}
        </main>
      </div>
    </div>
  );
}
