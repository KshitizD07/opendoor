import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import useCountdown from '@/hooks/useCountdown';

/**
 * Displays a live tabular countdown to an expiry timestamp and notifies
 * callers once per deadline when the timer reaches expiry.
 */
export default function CountdownTimer({ expiresAt, onExpire, className }) {
  const { minutes, seconds, isExpired, isUrgent } = useCountdown(expiresAt);
  const firedForRef = useRef(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (!expiresAt) {
      firedForRef.current = null;
      return;
    }
    if (isExpired && firedForRef.current !== expiresAt) {
      firedForRef.current = expiresAt;
      onExpireRef.current?.();
    }
  }, [expiresAt, isExpired]);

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
