import { Link } from 'react-router-dom';
import { DoorOpen } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Opendoor editorial architectural wordmark.
 *
 * @param {'sm'|'md'|'lg'|'xl'} [size='md']
 * @param {'light'|'ink'|'dark'} [theme='light']
 * @param {string} [href] - React Router path (or omit for static mark)
 */
export default function Logo({
  size = 'md',
  theme = 'light',
  href,
  showMark = true,
  className,
}) {
  const sizeClass = {
    sm: 'od-logo--sm',
    md: 'od-logo--md',
    lg: 'od-logo--lg',
    xl: 'od-logo--xl',
  }[size] ?? 'od-logo--md';

  const themeClass = {
    light: 'od-logo--light',
    ink:   'od-logo--ink',
    dark:  'od-logo--dark',
  }[theme] ?? 'od-logo--light';

  const content = (
    <span className={cn('od-logo', sizeClass, themeClass, className)}>
      {showMark && (
        <span className="od-logo-mark" aria-hidden="true">
          <DoorOpen size={15} strokeWidth={2} />
        </span>
      )}
      <span className="od-logo-word">
        <span className="od-logo-open">open</span>
        <span className="od-logo-door">door</span>
      </span>
    </span>
  );

  if (href) {
    return (
      <Link to={href} aria-label="Opendoor home" style={{ display: 'inline-flex', alignItems: 'center', borderRadius: '4px' }}>
        {content}
      </Link>
    );
  }

  return content;
}
