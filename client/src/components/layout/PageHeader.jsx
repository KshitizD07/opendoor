import { cn } from '@/lib/cn';
import { ThresholdReveal } from '@/components/motion';

/**
 * Page-level header sitting cleanly inside AppShell / RoleShell.
 */
export default function PageHeader({ title, subtitle, kicker, monochrome = false, action, border = true, className }) {
  return (
    <div
      className={cn('od-page-header', className)}
      style={!border ? { borderBottom: 'none' } : undefined}
    >
      <div className="od-container od-page-header-inner">
        <ThresholdReveal mode="mount" direction="left" duration={0.34}>
          <div>
            {kicker && (
              <p
                style={{
                  marginBottom: '4px',
                  fontSize: 'var(--text-body-sm)',
                  fontWeight: 500,
                  color: monochrome ? 'var(--text-secondary)' : 'var(--brand-primary)',
                }}
              >
                {kicker}
              </p>
            )}
            <h1 className="od-page-title">{title}</h1>
            {subtitle && <p className="od-page-subtitle">{subtitle}</p>}
          </div>
        </ThresholdReveal>
        {action && <div className="od-page-actions">{action}</div>}
      </div>
    </div>
  );
}
