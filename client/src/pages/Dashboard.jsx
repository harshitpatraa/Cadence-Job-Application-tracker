import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { listApplications } from '../api/applications';
import { listInterviews } from '../api/interviews';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { STATUSES, STATUS_STYLES } from '../lib/constants';
import { formatDate, formatTime, relativeDay } from '../lib/format';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { user } = useAuth();
  const { stats } = useOutletContext();
  const navigate = useNavigate();
  const firstName = user?.name?.split(' ')[0];

  const kpis = [
    { label: 'Total applications', icon: 'work_outline', value: stats?.total },
    { label: 'In progress', icon: 'pending_actions', value: stats?.inProgress },
    { label: 'Interviews', icon: 'video_call', value: stats?.interviews },
    { label: 'Offers', icon: 'workspace_premium', value: stats?.offers },
  ];

  const total = stats?.total ?? 0;

  // Latest activity: refetch whenever the total changes (something was added or removed).
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    if (!total) {
      setRecent([]);
      return undefined;
    }
    const controller = new AbortController();
    listApplications({ limit: 5, sortBy: 'updatedAt', sortDir: 'desc' }, controller.signal)
      .then((data) => setRecent(data.items))
      .catch(() => {});
    return () => controller.abort();
  }, [total]);

  // Next three interviews; refetch when the upcoming count changes (scheduled, cancelled or deleted).
  const [upcoming, setUpcoming] = useState([]);
  const upcomingCount = stats?.upcomingInterviews;
  useEffect(() => {
    if (upcomingCount == null) return undefined;
    const controller = new AbortController();
    listInterviews({ when: 'upcoming', limit: 3 }, controller.signal)
      .then((data) => setUpcoming(data.items))
      .catch(() => {});
    return () => controller.abort();
  }, [upcomingCount]);

  return (
    <>
      <div className="flex flex-col gap-g-xs">
        <h1 className="text-headline-lg-m text-balance lg:text-headline-lg">
          {greeting()}, {firstName}
        </h1>
        <p className="text-body-md text-ink-variant">Here is where your job search stands today.</p>
      </div>

      <section aria-label="Pipeline summary" className="grid gap-g-md sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="card flex flex-col gap-g-md p-g-lg">
            <div className="flex items-center justify-between text-ink-variant">
              <span className="text-label-lg">{kpi.label}</span>
              <span className="icon" aria-hidden="true">{kpi.icon}</span>
            </div>
            <p className="font-mono text-headline-md tabular-nums text-ink">{kpi.value ?? '–'}</p>
          </div>
        ))}
      </section>

      {stats && total === 0 ? (
        <section className="card flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-container/25 text-brand">
            <span className="icon" aria-hidden="true">add_task</span>
          </span>
          <div className="flex max-w-sm flex-col gap-g-xs">
            <h2 className="text-headline-sm text-ink">Your pipeline is empty</h2>
            <p className="text-body-md text-ink-variant">
              Applications you add will appear here with their stage, deadlines, and progress.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={() => navigate('/applications?new=1')}>
            <span className="icon" aria-hidden="true">add</span>
            Add application
          </button>
        </section>
      ) : (
        stats && (
          <div className="grid gap-g-lg xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section className="card flex flex-col" aria-labelledby="recent-heading">
              <div className="flex items-center justify-between px-g-lg py-g-md">
                <h2 id="recent-heading" className="text-title-lg text-ink">Recent activity</h2>
                <Link to="/applications" className="text-label-lg text-brand hover:underline">View all</Link>
              </div>
              <ul className="divide-y divide-outline-variant/30 border-t border-outline-variant/50">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-g-md px-g-lg py-3">
                    <div className="min-w-0">
                      <p className="truncate text-title-md text-ink">{a.company}</p>
                      <p className="truncate text-body-sm text-ink-variant">{a.role}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={a.status} />
                      <span className="font-mono text-[11px] tabular-nums text-outline">{formatDate(a.updatedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <div className="flex flex-col gap-g-lg">
              <section className="card flex flex-col" aria-labelledby="upcoming-heading">
                <div className="flex items-center justify-between px-g-lg py-g-md">
                  <h2 id="upcoming-heading" className="text-title-lg text-ink">Upcoming interviews</h2>
                  <Link to="/interviews" className="text-label-lg text-brand hover:underline">View all</Link>
                </div>
                {upcoming.length === 0 ? (
                  <p className="border-t border-outline-variant/50 px-g-lg py-g-md text-body-md text-ink-variant">
                    Nothing scheduled. When a recruiter replies, add the round on the Interviews page.
                  </p>
                ) : (
                  <ul className="divide-y divide-outline-variant/30 border-t border-outline-variant/50">
                    {upcoming.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-g-md px-g-lg py-3">
                        <div className="min-w-0">
                          <p className="truncate text-title-md text-ink">{i.application?.company}</p>
                          <p className="truncate text-body-sm text-ink-variant">{i.round}</p>
                        </div>
                        <span className="shrink-0 text-right font-mono text-mono-md tabular-nums text-cyan-accent">
                          {relativeDay(i.scheduledAt)}
                          <span className="block text-[11px] text-outline">{formatTime(i.scheduledAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card flex flex-col gap-g-md p-g-lg" aria-labelledby="stages-heading">
                <h2 id="stages-heading" className="text-title-lg text-ink">Pipeline by stage</h2>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-highest" role="img" aria-label="Share of applications in each stage">
                  {STATUSES.filter((s) => stats.byStatus[s] > 0).map((s) => (
                    <div key={s} className={STATUS_STYLES[s].bar} style={{ width: `${(stats.byStatus[s] / total) * 100}%` }} />
                  ))}
                </div>
                <ul className="flex flex-col gap-g-sm">
                  {STATUSES.map((s) => (
                    <li key={s} className="flex items-center justify-between text-body-md">
                      <span className="flex items-center gap-g-sm text-ink-variant">
                        <span className={`h-2 w-2 rounded-full ${STATUS_STYLES[s].dot}`} aria-hidden="true" />
                        {s}
                      </span>
                      <span className="font-mono text-mono-md tabular-nums text-ink">{stats.byStatus[s]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )
      )}
    </>
  );
}
