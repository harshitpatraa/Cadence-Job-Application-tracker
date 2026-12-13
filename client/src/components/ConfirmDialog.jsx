import { useId, useRef } from 'react';
import { useDialog } from '../hooks/useDialog';

export default function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', busy = false, onConfirm, onCancel }) {
  const panelRef = useRef(null);
  const titleId = useId();
  useDialog(open, onCancel, panelRef);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-g-md">
      <div className="animate-fade absolute inset-0 bg-surface-lowest/70 backdrop-blur-sm" onClick={onCancel} aria-hidden="true" />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-modal relative w-full max-w-sm rounded-lg border border-outline-variant/50 bg-surface-low p-g-lg shadow-2xl"
      >
        <h2 id={titleId} className="text-headline-sm text-ink">{title}</h2>
        <p className="mt-g-sm text-body-md text-ink-variant">{message}</p>
        <div className="mt-g-lg flex justify-end gap-g-sm">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded border border-outline-variant px-g-md py-2 text-label-lg text-ink hover:bg-surface-container disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded bg-rejected px-g-md py-2 text-label-lg text-white hover:bg-rejected/90 disabled:opacity-60"
          >
            {busy ? 'Deleting' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
