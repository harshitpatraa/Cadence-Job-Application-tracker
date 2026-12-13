import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getAnalytics } from '../api/analytics';
import { parseApiError } from '../api/axios';
import FunnelChart from '../components/FunnelChart';
import WeeklyChart from '../components/WeeklyChart';

const RANGES = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

const pct = (value) => (value == null ? '–' : `${value}%`);

function Kpi({ label, value, hint, icon }) {
  return (
    <div className="card flex flex-col gap-g-sm p-g-lg">
      <div className="flex items-center justify-between text-ink-variant">
        <span className="text-label-lg">{label}</span>
        <span className="icon" aria-hidden="true">{icon}</span>
      </div>
      <p className="font-mono text-headline-md tabular-nums text-ink">{value}</p>
      <p className="text-body-sm text-outline">{hint}</p>
    </div>
  );
}

function Card({ title, subtitle, children, className = '' }) {
  return (
    <section className={`card flex flex-col gap-g-md p-g-lg ${className}`}>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-title-lg text-ink">{title}</h2>
        {subtitle && <p className="text-body-sm text-ink-variant">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function RankedList({ rows, empty }) {
  if (rows.length === 0) return <p className="text-body-md text-ink-variant">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.applied), 1);
  return (
    <ul className="flex flex-col gap-g-md">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-g-md">
            <span className="truncate text-body-md text-ink">{row.name}</span>
            <span className="shrink-0 text-body-sm text-ink-variant">
              <span className="font-mono tabular-nums text-ink">{row.applied}</span> sent
              {row.interviews > 0 && <> · <span className="font-mono tabular-nums text-cyan-accent">{row.interviews}</span> interview{row.interviews === 1 ? '' : 's'}</>}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-highest" role="presentation">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(row.applied / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Analytics() {
  const [params, setParams] = useSearchParams();
  const range = RANGES.some((r) => r.value === params.get('range')) ? params.get('range') : '90d';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getAnalytics(range, controller.signal)
      .then((result) => {
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        if (err.code === 'ERR_CANCELED') return;
        setError(parseApiError(err).message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [range, reloadTick]);

  const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

  return (
    <>
      <div className="flex flex-col gap-g-md sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-g-xs">
          <h1 className="text-headline-lg-m lg:text-headline-lg">Analytics</h1>
          <p className="text-body-md text-ink-variant">See where your applications turn into replies, interviews and offers.</p>
        </div>
        <select
          aria-label="Time range"
          value={range}
          onChange={(e) => setParams({ range: e.target.value }, { replace: true })}
          className="self-start rounded border border-outline-variant bg-surface-low px-g-md py-3 text-body-md text-ink hover:border-outline focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 sm:self-auto"
        >
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {error && (
        <div role="alert" className="card flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
          <span className="icon text-error" aria-hidden="true">cloud_off</span>
          <p className="text-body-md text-ink-variant">{error}</p>
          <button type="button" className="btn-primary" onClick={() => setReloadTick((t) => t + 1)}>Try again</button>
        </div>
      )}

      {loading && !data && !error && (
        <div className="grid gap-g-md sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="card h-32 animate-pulse" />)}
        </div>
      )}

      {data && !error && (
        <div className={`flex flex-col gap-g-lg ${loading ? 'opacity-60 transition-opacity' : ''}`} aria-busy={loading}>
          <section aria-label="Key rates" className="grid gap-g-md sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Applications sent" value={data.applied} hint={`In the ${rangeLabel}`} icon="send" />
            <Kpi label="Response rate" value={pct(data.rates.response)} hint={`${data.counts.responded} of ${data.applied} replied, including rejections`} icon="mark_email_read" />
            <Kpi label="Interview rate" value={pct(data.rates.interview)} hint={`${data.counts.interviews} reached an interview`} icon="video_call" />
            <Kpi label="Offer rate" value={pct(data.rates.offer)} hint={`${data.counts.offers} ${data.counts.offers === 1 ? 'offer' : 'offers'}`} icon="workspace_premium" />
          </section>

          {data.applied === 0 ? (
            <div className="card flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-container/25 text-brand">
                <span className="icon" aria-hidden="true">bar_chart</span>
              </span>
              <div className="flex max-w-sm flex-col gap-g-xs">
                <h2 className="text-headline-sm text-ink">No applications in this period</h2>
                <p className="text-body-md text-ink-variant">Pick a longer range, or add an application to start building your numbers.</p>
              </div>
              <Link to="/applications?new=1" className="btn-primary">
                <span className="icon" aria-hidden="true">add</span>
                Add application
              </Link>
            </div>
          ) : (
            <div className="grid gap-g-lg xl:grid-cols-2">
              <Card title="Application funnel" subtitle={`How far applications got in the ${rangeLabel}`}>
                <FunnelChart funnel={data.funnel} />
              </Card>

              <div className="flex flex-col gap-g-lg">
                <Card title="Applications per week" subtitle="The last 12 weeks. The current week is highlighted.">
                  <WeeklyChart data={data.weekly} />
                </Card>
                <Card title="Waiting for a reply">
                  {data.awaitingReply > 0 ? (
                    <div className="flex flex-col items-start gap-g-md">
                      <p className="text-body-md text-ink-variant">
                        <span className="font-mono tabular-nums text-warning">{data.awaitingReply}</span>{' '}
                        {data.awaitingReply === 1 ? 'application has' : 'applications have'} had no update for {data.awaitingDays}+ days. A short, polite follow-up often gets a reply.
                      </p>
                      <Link to="/applications?status=Applied&sortBy=appliedDate&sortDir=asc" className="rounded border border-outline-variant px-g-md py-2 text-label-lg text-ink hover:bg-surface-container">
                        Review them
                      </Link>
                    </div>
                  ) : (
                    <p className="text-body-md text-ink-variant">You are caught up. Nothing has been waiting longer than {data.awaitingDays} days.</p>
                  )}
                </Card>
              </div>

              <Card title="Where you apply" subtitle="Sources, with how many led to an interview">
                <RankedList rows={data.sources} empty="Add a source to your applications to see which channels work." />
              </Card>

              <Card title="By job type">
                <RankedList rows={data.jobTypes} empty="No data yet." />
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  );
}
