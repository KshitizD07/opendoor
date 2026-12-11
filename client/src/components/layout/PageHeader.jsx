import { cn } from '@/lib/cn';
import { ThresholdReveal } from '@/components/motion';

/**
 * Page-level header sitting cleanly inside AppShell / RoleShell.
 */
export default function PageHeader({ title, subtitle, kicker, action, border = true, className }) {
  return (
    <div
      className={cn('od-page-header', className)}
      style={!border ? { borderBottom: 'none' } : undefined}
    >
      <ThresholdReveal mode="mount" direction="left" duration={0.34}>
        <div>
          {kicker && (
            <p className="od-label-caps" style={{ marginBottom: '4px', color: 'var(--brand-purple-deep)' }}>
              {kicker}
            </p>
          )}
          <h1 className="od-page-title">{title}</h1>
          {subtitle && <p className="od-page-subtitle">{subtitle}</p>}
        </div>
      </ThresholdReveal>
      {action && <div className="od-page-actions">{action}</div>}
    </div>
  );
}
