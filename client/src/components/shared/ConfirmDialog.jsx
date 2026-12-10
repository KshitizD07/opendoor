import { useEffect, useRef } from 'react';
import Button from '@/components/ui/Button';

/**
 * Accessible confirmation modal dialog consuming tokens.css.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  loading,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="od-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="od-confirm-title"
      onClick={onCancel}
    >
      <div className="od-modal" onClick={(e) => e.stopPropagation()}>
        <h2
          id="od-confirm-title"
          className="od-heading-lg"
          style={{ color: 'var(--text-primary)', marginBottom: 'var(--space-2)' }}
        >
          {title}
        </h2>
        {description && (
          <p
            style={{
              fontSize: 'var(--text-body-md)',
              color: 'var(--text-secondary)',
              lineHeight: 'var(--lh-body-md)',
            }}
          >
            {description}
          </p>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 'var(--space-2)',
            marginTop: 'var(--space-6)',
          }}
        >
          <Button ref={cancelRef} variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={confirmVariant} size="sm" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
