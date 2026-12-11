import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DoorSwingPanel } from '@/components/motion';
import Button from '@/components/ui/Button';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible confirmation modal dialog with Escape handling and keyboard focus-trapping.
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
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    cancelRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!loading) onCancelRef.current?.();
        return;
      }

      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
      if (!focusables.length) {
        e.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, loading]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="od-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="od-confirm-title"
          aria-describedby={description ? 'od-confirm-desc' : undefined}
          onClick={() => !loading && onCancel?.()}
        >
          <DoorSwingPanel
            ref={dialogRef}
            hinge="left"
            className="od-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="od-confirm-title"
              className="od-heading-lg"
              style={{ color: 'var(--text-primary)', marginBottom: 'var(--space-2)' }}
            >
              {title}
            </h2>
            {description && (
              <p
                id="od-confirm-desc"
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
              <Button ref={cancelRef} variant="secondary" size="sm" disabled={loading} onClick={onCancel}>
                Cancel
              </Button>
              <Button variant={confirmVariant} size="sm" loading={loading} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </div>
          </DoorSwingPanel>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
