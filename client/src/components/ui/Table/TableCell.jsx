import { cn } from '@/lib/cn';

export default function TableCell({
  children,
  label,
  align = 'left',
  muted,
  nowrap,
  mono,
  className,
  ...rest
}) {
  return (
    <td
      data-label={label}
      className={cn(
        align === 'center' && 'od-table-cell--center',
        align === 'right' && 'od-table-cell--right',
        muted && 'od-table-cell--muted',
        nowrap && 'od-table-cell--nowrap',
        mono && 'od-mono',
        className
      )}
      {...rest}
    >
      <span className="od-table-cell-value">{children}</span>
    </td>
  );
}
