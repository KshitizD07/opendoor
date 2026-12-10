import { cn } from '@/lib/cn';

export default function Divider({ label, className }) {
  if (!label) {
    return <hr className={cn('od-divider', className)} />;
  }

  return (
    <div className={cn('od-divider-labeled', className)}>
      <hr className="od-divider" />
      <span>{label}</span>
      <hr className="od-divider" />
    </div>
  );
}
