import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

/**
 * Controlled form input with label, error, hint, and optional monospace mode.
 */
const Input = forwardRef(function Input(
  {
    label,
    name,
    id,
    type = 'text',
    value,
    onChange,
    placeholder,
    error,
    hint,
    required,
    disabled,
    readOnly,
    mono = false,
    autoComplete,
    className,
    inputClassName,
    ...rest
  },
  ref
) {
  const fieldId = id ?? name;
  const hasError = Boolean(error);

  return (
    <div className={cn('od-field', className)}>
      {label && (
        <label htmlFor={fieldId} className="od-label">
          {label}
          {required && (
            <span className="od-label-req" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <input
        ref={ref}
        id={fieldId}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        autoComplete={autoComplete}
        className={cn(
          'od-input',
          mono && 'od-input--mono',
          hasError && 'od-input--error',
          inputClassName
        )}
        aria-invalid={hasError}
        aria-describedby={
          hasError ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
        }
        {...rest}
      />
      {hasError && (
        <p id={`${fieldId}-error`} className="od-field-error" role="alert">
          {error}
        </p>
      )}
      {hint && !hasError && (
        <p id={`${fieldId}-hint`} className="od-field-hint">
          {hint}
        </p>
      )}
    </div>
  );
});

export default Input;

/**
 * Controlled select primitive sharing tokens & validation styles with Input.
 */
export const Select = forwardRef(function Select(
  {
    label,
    name,
    id,
    value,
    onChange,
    error,
    hint,
    required,
    disabled,
    children,
    className,
    selectClassName,
    ...rest
  },
  ref
) {
  const fieldId = id ?? name;
  const hasError = Boolean(error);

  return (
    <div className={cn('od-field', className)}>
      {label && (
        <label htmlFor={fieldId} className="od-label">
          {label}
          {required && (
            <span className="od-label-req" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <select
        ref={ref}
        id={fieldId}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={cn(
          'od-select',
          hasError && 'od-select--error',
          selectClassName
        )}
        aria-invalid={hasError}
        aria-describedby={
          hasError ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
        }
        {...rest}
      >
        {children}
      </select>
      {hasError && (
        <p id={`${fieldId}-error`} className="od-field-error" role="alert">
          {error}
        </p>
      )}
      {hint && !hasError && (
        <p id={`${fieldId}-hint`} className="od-field-hint">
          {hint}
        </p>
      )}
    </div>
  );
});
