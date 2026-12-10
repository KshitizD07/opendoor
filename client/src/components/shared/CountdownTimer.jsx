import { cn } from '@/lib/cn';
import useCountdown from '@/hooks/useCountdown';

/**
 * Displays a live tabular countdown to an expiry timestamp.
 */
export default function CountdownTimer({ expiresAt, className }) {
  const { minutes, seconds, isExpired, isUrgent } = useCountdown(expiresAt);

  if (isExpired) {
    return (
      <span
        className={cn('od-mono', className)}
        style={{
          fontSize: 'var(--text-body-sm)',
          fontWeight: 600,
          color: 'var(--state-danger-fg)',
        }}
      >
        Expired
      </span>
    );
  }

  const display = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <span
      className={cn('od-mono', className)}
      style={{
        fontSize: 'var(--text-mono-md)',
        fontWeight: 600,
        color: isUrgent ? 'var(--brand-accent)' : 'var(--text-primary)',
      }}
    >
      {display}
    </span>
  );
}
