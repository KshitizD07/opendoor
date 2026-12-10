import clsx from 'clsx';
import { BedDouble, Lock, CheckCircle2, Ban } from 'lucide-react';

/**
 * Status definitions:
 * - 'available': selectable bed
 * - 'soft_locked': held by a student in payment checkout (10m TTL)
 * - 'assigned': confirmed occupancy
 * - 'blocked': maintenance/quarantine hold
 */
export default function BedCell({
  bed,
  isSelected,
  onSelect,
  disabled,
}) {
  const { id, code, status, price, occupantGender } = bed;

  const isAvailable = status === 'available';
  const isLocked = status === 'soft_locked';
  const isAssigned = status === 'assigned';
  const isBlocked = status === 'blocked';

  return (
    <button
      type="button"
      onClick={() => isAvailable && onSelect && onSelect(bed)}
      disabled={!isAvailable || disabled}
      className={clsx(
        'group relative flex items-center justify-between p-3 rounded-lg border text-left transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple',
        isSelected && 'border-brand-purple bg-brand-purple-muted/50 ring-1 ring-brand-purple shadow-sm',
        isAvailable && !isSelected && 'border-surface-border bg-surface-panel hover:border-brand-purple/50 hover:bg-surface-bg cursor-pointer',
        isLocked && 'border-amber-300 bg-warning-muted/40 cursor-not-allowed opacity-85',
        isAssigned && 'border-surface-border bg-surface-bg/80 cursor-not-allowed opacity-60',
        isBlocked && 'border-danger-muted bg-danger-muted/30 cursor-not-allowed opacity-50'
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={clsx(
            'w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors',
            isSelected && 'bg-brand-purple text-white',
            isAvailable && !isSelected && 'bg-surface-bg text-ink-secondary group-hover:bg-brand-purple/10 group-hover:text-brand-purple',
            isLocked && 'bg-amber-100 text-warning',
            isAssigned && 'bg-surface-border text-ink-muted',
            isBlocked && 'bg-danger-muted text-danger'
          )}
        >
          {isSelected ? (
            <CheckCircle2 size={15} />
          ) : isLocked ? (
            <Lock size={13} />
          ) : isBlocked ? (
            <Ban size={13} />
          ) : (
            <BedDouble size={14} />
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-primary truncate tracking-tight">
            Bed {code}
          </p>
          <p className="text-[10px] text-ink-muted capitalize">
            {isSelected ? 'Selected' : isAvailable ? 'Available' : isLocked ? 'Hold in cart' : isAssigned ? 'Occupied' : 'Blocked'}
          </p>
        </div>
      </div>

      <div className="text-right pl-2 shrink-0">
        <span
          className={clsx(
            'text-[11px] font-mono font-medium',
            isSelected ? 'text-brand-purple font-semibold' : 'text-ink-secondary'
          )}
        >
          ₹{(price / 100).toLocaleString('en-IN')}
        </span>
      </div>
    </button>
  );
}
