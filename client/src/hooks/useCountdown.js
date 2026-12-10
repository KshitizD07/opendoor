import { useState, useEffect } from 'react';

/**
 * Counts down to an ISO timestamp.
 *
 * @param {string|Date|null} expiresAt - ISO string or Date of the deadline
 * @returns {{ secondsLeft, minutes, seconds, isExpired, isUrgent }}
 *
 * @example
 * const { minutes, seconds, isUrgent, isExpired } = useCountdown(booking.lockExpiresAt);
 */
export default function useCountdown(expiresAt) {
  const calc = () =>
    expiresAt ? Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000)) : 0;

  const [secondsLeft, setSecondsLeft] = useState(calc);

  useEffect(() => {
    if (!expiresAt) return;
    setSecondsLeft(calc());

    const id = setInterval(() => {
      const left = calc();
      setSecondsLeft(left);
      if (left <= 0) clearInterval(id);
    }, 1000);

    return () => clearInterval(id);
  }, [expiresAt]);

  return {
    secondsLeft,
    minutes:   Math.floor(secondsLeft / 60),
    seconds:   secondsLeft % 60,
    isExpired: secondsLeft <= 0,
    isUrgent:  secondsLeft > 0 && secondsLeft <= 120, // under 2 minutes
  };
}
