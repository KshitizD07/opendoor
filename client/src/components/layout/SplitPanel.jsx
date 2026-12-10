import { cn } from '@/lib/cn';

/**
 * Responsive split-panel layout (stacks vertically on mobile/tablet, side-by-side on desktop).
 */
export default function SplitPanel({ left, right, className }) {
  return (
    <div className={cn('od-split-panel', className)}>
      <div className="od-split-left">{left}</div>
      <div className="od-split-right">{right}</div>
    </div>
  );
}
