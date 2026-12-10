import { createContext, useContext, useState, useCallback } from 'react';
import { cn } from '@/lib/cn';

const ToastContext = createContext(null);

const VARIANT_CLASS = {
  info:    'od-toast--info',
  success: 'od-toast--success',
  error:   'od-toast--error',
  warning: 'od-toast--warning',
};

function ToastContainer({ toasts, onRemove }) {
  if (!toasts.length) return null;

  return (
    <div className="od-toast-stack" aria-live="polite">
      {toasts.map(({ id, message, type }) => (
        <div
          key={id}
          role="status"
          className={cn('od-toast', VARIANT_CLASS[type] ?? VARIANT_CLASS.info)}
        >
          <span style={{ flex: 1, lineHeight: 1.4 }}>{message}</span>
          <button
            type="button"
            onClick={() => onRemove(id)}
            className="od-toast-close"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => removeToast(id), duration);
      return id;
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
