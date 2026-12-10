import { Link, useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  BedDouble,
  DoorOpen,
  ShieldCheck,
  ScanLine,
  Settings,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import useAuth from '@/hooks/useAuth';
import { NAV_ITEMS } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Avatar from '@/components/ui/Avatar';

const ICON_MAP = {
  grid: LayoutGrid,
  bed: BedDouble,
  door: DoorOpen,
  shield: ShieldCheck,
  scan: ScanLine,
  settings: Settings,
};

/**
 * Standalone token-driven Sidebar (used inside AppShell or custom views).
 */
export default function Sidebar({ roleOverride }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  const role = roleOverride ?? user?.role ?? 'student';
  const navItems = NAV_ITEMS[role] ?? NAV_ITEMS.student;

  return (
    <aside className="od-sidebar" aria-label="Primary sidebar">
      <div className="od-sidebar-brand">
        <Logo size="sm" theme="light" href="/" />
      </div>

      <nav className="od-sidebar-nav">
        {navItems.map(({ label, href, icon }) => {
          const Icon = ICON_MAP[icon];
          const isActive = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              to={href}
              className={cn('od-nav-link', isActive && 'od-nav-link--active')}
            >
              {Icon && <Icon size={16} strokeWidth={1.9} aria-hidden="true" />}
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="od-sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Avatar name={user?.fullName ?? 'Resident'} size="sm" />
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 'var(--text-body-sm)', fontWeight: 600 }}>
              {user?.fullName ?? 'Guest View'}
            </p>
            <p style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
              {role.replace('_', ' ')}
            </p>
          </div>
        </div>
        {user && (
          <button type="button" onClick={logout} className="od-btn od-btn--ghost od-btn--xs">
            <LogOut size={13} aria-hidden="true" />
            Sign out
          </button>
        )}
      </div>
    </aside>
  );
}
