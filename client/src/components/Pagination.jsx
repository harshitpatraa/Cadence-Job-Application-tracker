import { PAGE_SIZES } from '../lib/constants';

export default function Pagination({ pagination, onPage, onLimit }) {
  const { page, limit, total, totalPages, hasNext, hasPrev } = pagination;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  const arrow = 'flex h-8 w-8 items-center justify-center rounded text-ink-variant transition-colors duration-state hover:bg-surface-container hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

  return (
    <div className="flex flex-col gap-g-sm border-t border-outline-variant/50 px-g-md py-g-sm text-body-md text-ink-variant sm:flex-row sm:items-center sm:justify-between">
      <p className="tabular-nums">
        Showing <span className="text-ink">{from}–{to}</span> of <span className="text-ink">{total}</span>
      </p>
      <div className="flex items-center gap-g-md">
        <label className="flex items-center gap-g-sm text-body-sm">
          Rows
          <select
            value={limit}
            onChange={(e) => onLimit(Number(e.target.value))}
            className="rounded border border-outline-variant bg-surface-low px-2 py-1 text-body-sm text-ink"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-g-xs">
          <button type="button" className={arrow} onClick={() => onPage(page - 1)} disabled={!hasPrev} aria-label="Previous page">
            <span className="icon" aria-hidden="true">chevron_left</span>
          </button>
          <span className="min-w-[72px] text-center font-mono text-mono-md tabular-nums text-ink">
            {page} / {totalPages}
          </span>
          <button type="button" className={arrow} onClick={() => onPage(page + 1)} disabled={!hasNext} aria-label="Next page">
            <span className="icon" aria-hidden="true">chevron_right</span>
          </button>
        </div>
      </div>
    </div>
  );
}
