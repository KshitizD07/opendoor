import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

const VARIANT_ICONS = {
  danger: XCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

/**
 * Shared inline alert banner primitive aligned with Opendoor status tokens.
 */
export default function AlertBanner({
  variant = 'danger',
  title,
  action,
  children,
  className,
  role = 'alert',
}) {
  if (!children && !title) return null;

  const Icon = VARIANT_ICONS[variant] ?? AlertTriangle;

  return (
    <div role={role} className={cn('od-alert', `od-alert--${variant}`, className)}>
      <Icon size={16} className="od-alert-icon" aria-hidden="true" />
      <div className="od-alert-body">
        {title && <p className="od-alert-title">{title}</p>}
        {children && <div className="od-alert-text">{children}</div>}
        {action && <div className="od-alert-action">{action}</div>}
      </div>
    </div>
  );
}
