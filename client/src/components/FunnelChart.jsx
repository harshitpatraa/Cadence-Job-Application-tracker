import { STATUS_STYLES } from '../lib/constants';

export default function FunnelChart({ funnel }) {
  const applied = funnel[0]?.count ?? 0;

  return (
    <ol className="flex flex-col gap-g-md">
      {funnel.map((row, i) => {
        const width = applied ? Math.max((row.count / applied) * 100, row.count > 0 ? 2 : 0) : 0;
        return (
          <li key={row.stage} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-g-md">
              <span className="text-body-md text-ink">{row.stage}</span>
              <span className="font-mono text-mono-md tabular-nums text-ink">{row.count}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-highest" role="presentation">
              <div className={`h-full rounded-full transition-[width] duration-surface ease-surface ${STATUS_STYLES[row.stage].bar}`} style={{ width: `${width}%` }} />
            </div>
            <p className="text-body-sm text-outline">
              {i === 0
                ? 'Every application you have sent'
                : row.fromPrevious == null
                  ? `Nobody reached ${funnel[i - 1].stage} yet`
                  : `${row.fromPrevious}% of those who reached ${funnel[i - 1].stage}`}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
