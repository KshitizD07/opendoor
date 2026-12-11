import { cn } from '@/lib/cn';

const VARIANT_MAP = {
  success: 'od-badge--success',
  warning: 'od-badge--warning',
  danger:  'od-badge--danger',
  info:    'od-badge--info',
  neutral: 'od-badge--neutral',
  primary: 'od-badge--primary',
  purple:  'od-badge--purple',
  gold:    'od-badge--gold',
  accent:  'od-badge--accent',
  // Legacy compatibility aliases
  green:   'od-badge--success',
  blue:    'od-badge--info',
  muted:   'od-badge--neutral',
};

/**
 * Semantic status or category pill consuming CONTRACT/design-tokens.md § 3.3.
 *
 * @param {'success'|'warning'|'danger'|'info'|'neutral'|'primary'|'purple'|'gold'|'accent'} [variant='neutral']
 * @param {'sm'|'md'} [size='sm']
 * @param {boolean} [dot=false]
 */
export default function Badge({
  children,
  variant = 'neutral',
  size = 'sm',
  dot = false,
  className,
}) {
  return (
    <span
      className={cn(
        'od-badge',
        size === 'md' ? 'od-badge--md' : 'od-badge--sm',
        VARIANT_MAP[variant] ?? VARIANT_MAP.neutral,
        className
      )}
    >
      {dot && <span className="od-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
