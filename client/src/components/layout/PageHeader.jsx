import { cn } from '@/lib/cn';

/**
 * Page-level header sitting cleanly inside AppShell / RoleShell.
 */
export default function PageHeader({ title, subtitle, kicker, action, border = true, className }) {
  return (
    <div
      className={cn('od-page-header', className)}
      style={!border ? { borderBottom: 'none' } : undefined}
    >
      <div>
        {kicker && (
          <p className="od-label-caps" style={{ marginBottom: '4px', color: 'var(--brand-primary)' }}>
            {kicker}
          </p>
        )}
        <h1 className="od-page-title">{title}</h1>
        {subtitle && <p className="od-page-subtitle">{subtitle}</p>}
      </div>
      {action && <div className="od-page-actions">{action}</div>}
    </div>
  );
}
