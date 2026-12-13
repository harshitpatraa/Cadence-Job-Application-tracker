import { useId, useRef } from 'react';
import { useDialog } from '../hooks/useDialog';

export default function Drawer({ open, title, onClose, children }) {
  const panelRef = useRef(null);
  const titleId = useId();
  useDialog(open, onClose, panelRef);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="animate-fade absolute inset-0 bg-surface-lowest/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-drawer absolute right-0 top-0 flex h-full w-full max-w-lg flex-col border-l border-outline-variant/50 bg-surface-low shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-outline-variant/50 px-g-lg py-g-md">
          <h2 id={titleId} className="text-headline-sm text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded text-ink-variant hover:bg-surface-container hover:text-ink"
          >
            <span className="icon" aria-hidden="true">close</span>
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
