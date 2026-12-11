import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
import Spinner from './Spinner';

const VARIANT_CLASS = {
  primary:   'od-btn--primary',
  ink:       'od-btn--ink',
  purple:    'od-btn--purple',
  gold:      'od-btn--gold',
  secondary: 'od-btn--secondary',
  ghost:     'od-btn--ghost',
  accent:    'od-btn--accent',
  danger:    'od-btn--danger',
  success:   'od-btn--primary',
  link:      'od-btn--link',
};

const SIZE_CLASS = {
  xs: 'od-btn--xs',
  sm: 'od-btn--sm',
  md: 'od-btn--md',
  lg: 'od-btn--lg',
};

/**
 * Shared Button primitive consuming tokens.css / primitives.css.
 *
 * @param {'primary'|'ink'|'purple'|'gold'|'secondary'|'ghost'|'accent'|'danger'|'link'} [variant='primary']
 * @param {'xs'|'sm'|'md'|'lg'} [size='md']
 */
const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    disabled = false,
    type = 'button',
    onClick,
    className,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        'od-btn',
        VARIANT_CLASS[variant] ?? VARIANT_CLASS.primary,
        SIZE_CLASS[size] ?? SIZE_CLASS.md,
        fullWidth && 'od-btn--full',
        className
      )}
      {...rest}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  );
});

export default Button;
