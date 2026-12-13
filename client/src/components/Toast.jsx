export default function Toast({ notice }) {
  if (!notice) return null;
  const error = notice.tone === 'error';
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="animate-modal fixed bottom-6 left-1/2 z-[70] flex max-w-[90vw] -translate-x-1/2 items-center gap-g-sm rounded-full border border-outline-variant/60 bg-surface-high px-g-md py-2 text-label-lg text-ink shadow-xl"
    >
      <span className={`icon icon-fill ${error ? 'text-error' : 'text-success'}`} aria-hidden="true">
        {error ? 'error' : 'check_circle'}
      </span>
      {notice.message}
    </div>
  );
}
