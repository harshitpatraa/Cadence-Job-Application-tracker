import { forwardRef, useId, useState } from 'react';

/** Labelled form control. `as` can be 'input' (default), 'textarea' or 'select' (pass <option>s as children). */
const Field = forwardRef(function Field({ label, error, hint, as: Control = 'input', type = 'text', children, className = '', ...props }, ref) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = Control === 'input' && type === 'password';
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  const controlProps = {
    id,
    ref,
    className: `input ${isPassword ? 'pr-12' : ''} ${Control === 'textarea' ? 'min-h-[96px] resize-y' : ''}`,
    'aria-invalid': error ? 'true' : 'false',
    'aria-describedby': describedBy,
    ...props,
  };
  if (Control === 'input') controlProps.type = isPassword && visible ? 'text' : type;

  return (
    <div className={`flex flex-col gap-g-xs ${className}`}>
      <label htmlFor={id} className="text-label-lg text-ink">
        {label}
      </label>
      <div className="relative">
        <Control {...controlProps}>{children}</Control>
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-outline hover:text-ink"
          >
            <span className="icon" aria-hidden="true">{visible ? 'visibility_off' : 'visibility'}</span>
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-body-sm text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-body-sm text-outline">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default Field;
