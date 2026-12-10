import { cn } from '@/lib/cn';

const SIZES = {
  xs: 'od-avatar--xs',
  sm: 'od-avatar--sm',
  md: 'od-avatar--md',
  lg: 'od-avatar--lg',
};

export default function Avatar({ name, src, size = 'md', className }) {
  const initials = name
    ? name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '?';

  return (
    <span
      className={cn('od-avatar', SIZES[size] ?? SIZES.md, className)}
      aria-label={name ?? 'User avatar'}
    >
      {src ? <img src={src} alt={name ?? 'User'} /> : initials}
    </span>
  );
}
