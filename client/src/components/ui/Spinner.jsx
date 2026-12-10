import { cn } from '@/lib/cn';

const SIZES = {
  sm: 'od-spinner--sm',
  md: 'od-spinner--md',
  lg: 'od-spinner--lg',
};

export default function Spinner({ size = 'md', className }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('od-spinner', SIZES[size] ?? SIZES.md, className)}
    />
  );
}
