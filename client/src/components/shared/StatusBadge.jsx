import Badge from '@/components/ui/Badge';
import {
  STATUS_COLOR_MAP,
  USER_STATUS_LABELS,
  BOOKING_STATUS_LABELS,
  GATEPASS_STATUS_LABELS,
} from '@/lib/constants';

const ALL_LABELS = {
  ...USER_STATUS_LABELS,
  ...BOOKING_STATUS_LABELS,
  ...GATEPASS_STATUS_LABELS,
  paid: 'Paid',
  verified: 'Verified',
  late_alert: 'Late Alert',
  conflict: 'Conflict',
  available: 'Available',
};

/**
 * Domain-aware status pill mapped cleanly to CONTRACT/design-tokens.md semantic tokens.
 */
export default function StatusBadge({ status, domain, size = 'sm', dot = true, className }) {
  const domainMap =
    domain === 'user'
      ? USER_STATUS_LABELS
      : domain === 'booking'
        ? BOOKING_STATUS_LABELS
        : domain === 'gatepass'
          ? GATEPASS_STATUS_LABELS
          : ALL_LABELS;

  const label = domainMap[status] ?? ALL_LABELS[status] ?? status;
  const variant = STATUS_COLOR_MAP[status] ?? 'neutral';

  return (
    <Badge variant={variant} size={size} dot={dot} className={className}>
      {label}
    </Badge>
  );
}
