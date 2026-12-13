import { useId } from 'react';

/** Labelled on/off switch. */
export default function Switch({ checked, onChange, label, description, disabled = false }) {
  const labelId = useId();
  const descId = useId();

  return (
    <div className={`flex items-start justify-between gap-g-md ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span id={labelId} className="text-label-lg text-ink">{label}</span>
        {description && <span id={descId} className="text-body-sm text-ink-variant">{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors duration-state disabled:cursor-not-allowed ${
          checked ? 'bg-indigo-accent' : 'bg-surface-highest'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-state ${checked ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  );
}
