import { cn } from '@/lib/cn';

export default function EmptyState({ title, description, action, icon, className }) {
  return (
    <div className={cn('od-empty', className)}>
      {icon && <div className="od-empty-icon">{icon}</div>}
      <p className="od-empty-title">{title}</p>
      {description && <p className="od-empty-desc">{description}</p>}
      {action && <div className="od-empty-action">{action}</div>}
    </div>
  );
}
