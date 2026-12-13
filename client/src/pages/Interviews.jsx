import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { notifyApplicationsChanged } from '../api/applications';
import { parseApiError } from '../api/axios';
import { createInterview, deleteInterview, listInterviews, updateInterview } from '../api/interviews';
import ConfirmDialog from '../components/ConfirmDialog';
import Drawer from '../components/Drawer';
import InterviewForm from '../components/InterviewForm';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import Toast from '../components/Toast';
import { useNotice } from '../hooks/useNotice';
import { PAGE_SIZES } from '../lib/constants';
import { formatTime, relativeDay } from '../lib/format';

const OUTCOME_STYLES = {
  Passed: 'bg-success-container text-success-on',
  Failed: 'bg-rejected-container text-rejected-on',
  Pending: 'bg-surface-highest text-ink-variant',
};

function DateBlock({ iso }) {
  const d = new Date(iso);
  return (
    <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded border border-outline-variant/50 bg-surface-container" aria-hidden="true">
      <span className="text-label-md uppercase text-ink-variant">{d.toLocaleString('en-IN', { month: 'short' })}</span>
      <span className="font-mono text-headline-sm tabular-nums text-ink">{d.getDate()}</span>
    </div>
  );
}

function InterviewRow({ interview, past, onEdit, onDelete }) {
  const overdueUpdate = past && interview.status === 'Scheduled';
  const iconButton = 'flex h-8 w-8 items-center justify-center rounded text-ink-variant transition-colors duration-state hover:bg-surface-high hover:text-ink';

  return (
    <li className="card flex gap-g-md p-g-md">
      <DateBlock iso={interview.scheduledAt} />
      <div className="flex min-w-0 flex-1 flex-col gap-g-xs">
        <div className="flex flex-wrap items-center gap-g-sm">
          <h3 className="text-title-md text-ink">{interview.round}</h3>
          {interview.status === 'Cancelled' && (
            <span className="rounded-full bg-surface-highest px-2.5 py-0.5 text-label-md text-ink-variant">Cancelled</span>
          )}
          {interview.status === 'Completed' && (
            <span className={`rounded-full px-2.5 py-0.5 text-label-md ${OUTCOME_STYLES[interview.outcome]}`}>
              {interview.outcome === 'Pending' ? 'Awaiting result' : interview.outcome}
            </span>
          )}
          {overdueUpdate && (
            <span className="rounded-full bg-warning-container px-2.5 py-0.5 text-label-md text-warning-on">Update result</span>
          )}
        </div>

        <p className="flex flex-wrap items-center gap-x-g-sm text-body-md text-ink-variant">
          <span className="text-ink">{interview.application?.company}</span>
          <span aria-hidden="true" className="text-outline">·</span>
          <span>{interview.application?.role}</span>
          {interview.application?.status && <StatusBadge status={interview.application.status} />}
        </p>

        <p className="flex flex-wrap items-center gap-x-g-sm text-body-sm text-ink-variant">
          <span className="font-mono tabular-nums text-cyan-accent">
            {relativeDay(interview.scheduledAt)}, {formatTime(interview.scheduledAt)}
          </span>
          <span aria-hidden="true" className="text-outline">·</span>
          <span>{interview.type}</span>
          <span aria-hidden="true" className="text-outline">·</span>
          <span>{interview.mode}</span>
          {interview.interviewer && (
            <>
              <span aria-hidden="true" className="text-outline">·</span>
              <span>{interview.interviewer}</span>
            </>
          )}
        </p>

        {interview.prepNotes && <p className="line-clamp-2 text-body-sm text-outline">{interview.prepNotes}</p>}
      </div>

      <div className="flex shrink-0 items-start gap-g-xs">
        {interview.meetingLink && !past && (
          <a href={interview.meetingLink} target="_blank" rel="noopener noreferrer" className={`${iconButton} text-cyan-accent`} aria-label={`Open meeting link for ${interview.round}`}>
            <span className="icon text-[18px]" aria-hidden="true">videocam</span>
          </a>
        )}
        <button type="button" className={iconButton} onClick={() => onEdit(interview)} aria-label={`Edit ${interview.round}`}>
          <span className="icon text-[18px]" aria-hidden="true">edit</span>
        </button>
        <button type="button" className={`${iconButton} hover:text-rejected`} onClick={() => onDelete(interview)} aria-label={`Delete ${interview.round}`}>
          <span className="icon text-[18px]" aria-hidden="true">delete</span>
        </button>
      </div>
    </li>
  );
}

export default function Interviews() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'past' ? 'past' : 'upcoming';
  const page = Math.max(parseInt(params.get('page') || '1', 10) || 1, 1);
  const limit = PAGE_SIZES.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10;

  const setParam = (patch) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
        return next;
      },
      { replace: true }
    );

  const [data, setData] = useState({ items: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [notice, notify] = useNotice();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listInterviews({ when: tab, page, limit }, controller.signal)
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
  }, [tab, page, limit, reloadTick]);

  // Deleting the last item on a page leaves nothing to show; step back one page.
  useEffect(() => {
    const totalPages = data.pagination?.totalPages;
    if (!loading && totalPages && page > totalPages) setParam({ page: totalPages > 1 ? totalPages : '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.pagination, loading, page]);

  const refresh = () => {
    setReloadTick((t) => t + 1);
    notifyApplicationsChanged(); // sidebar count and dashboard
  };

  const [drawer, setDrawer] = useState(null); // { interview } where interview is null when scheduling
  const handleSave = async (payload) => {
    const editing = drawer.interview;
    if (editing) await updateInterview(editing.id, payload);
    else await createInterview(payload);
    setDrawer(null);
    notify(editing ? 'Changes saved' : 'Interview scheduled');
    refresh();
  };

  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteInterview(toDelete.id);
      setToDelete(null);
      setDrawer(null);
      notify('Interview deleted');
      refresh();
    } catch (err) {
      setToDelete(null);
      notify(parseApiError(err).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const { items, pagination } = data;
  const past = tab === 'past';
  const isEmpty = !loading && !error && items.length === 0;

  const tabClass = (active) =>
    `rounded px-g-md py-2 text-label-lg transition-colors duration-state ${
      active ? 'bg-brand-container/25 text-brand' : 'text-ink-variant hover:bg-surface-container hover:text-ink'
    }`;

  return (
    <>
      <div className="flex flex-col gap-g-md sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-g-xs">
          <h1 className="text-headline-lg-m lg:text-headline-lg">Interviews</h1>
          <p className="text-body-md text-ink-variant">Schedule rounds, keep prep notes, and record how each one went.</p>
        </div>
        <button type="button" className="btn-primary self-start sm:self-auto" onClick={() => setDrawer({ interview: null })}>
          <span className="icon" aria-hidden="true">add</span>
          Schedule interview
        </button>
      </div>

      <div role="tablist" aria-label="Interview timing" className="flex gap-g-xs">
        <button type="button" role="tab" aria-selected={!past} className={tabClass(!past)} onClick={() => setParam({ tab: '', page: '' })}>
          Upcoming
        </button>
        <button type="button" role="tab" aria-selected={past} className={tabClass(past)} onClick={() => setParam({ tab: 'past', page: '' })}>
          Past
        </button>
      </div>

      <section aria-label={past ? 'Past interviews' : 'Upcoming interviews'} aria-busy={loading} className="flex flex-col gap-g-md">
        {loading && items.length === 0 && (
          <ul className="flex flex-col gap-g-md" aria-hidden="true">
            {[0, 1, 2].map((i) => <li key={i} className="card h-24 animate-pulse" />)}
          </ul>
        )}

        {items.length > 0 && (
          <ul className={`flex flex-col gap-g-md ${loading ? 'opacity-60 transition-opacity' : ''}`}>
            {items.map((interview) => (
              <InterviewRow key={interview.id} interview={interview} past={past} onEdit={(i) => setDrawer({ interview: i })} onDelete={setToDelete} />
            ))}
          </ul>
        )}

        {error && (
          <div role="alert" className="card flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
            <span className="icon text-error" aria-hidden="true">cloud_off</span>
            <p className="text-body-md text-ink-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={() => setReloadTick((t) => t + 1)}>Try again</button>
          </div>
        )}

        {isEmpty && (
          <div className="card flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-container/25 text-brand">
              <span className="icon" aria-hidden="true">{past ? 'history' : 'event_available'}</span>
            </span>
            <div className="flex max-w-sm flex-col gap-g-xs">
              <h2 className="text-headline-sm text-ink">{past ? 'No past interviews yet' : 'No upcoming interviews'}</h2>
              <p className="text-body-md text-ink-variant">
                {past ? 'Completed and cancelled interviews will collect here.' : 'When a recruiter replies, schedule the round here so it never slips.'}
              </p>
            </div>
            {!past && (
              <button type="button" className="btn-primary" onClick={() => setDrawer({ interview: null })}>
                <span className="icon" aria-hidden="true">add</span>
                Schedule interview
              </button>
            )}
          </div>
        )}

        {pagination && pagination.total > 0 && (
          <div className="card overflow-hidden">
            <Pagination pagination={pagination} onPage={(p) => setParam({ page: p > 1 ? p : '' })} onLimit={(l) => setParam({ limit: l, page: '' })} />
          </div>
        )}
      </section>

      <Drawer open={Boolean(drawer)} title={drawer?.interview ? 'Edit interview' : 'Schedule interview'} onClose={() => setDrawer(null)}>
        {drawer && (
          <InterviewForm
            key={drawer.interview?.id || 'new'}
            interview={drawer.interview}
            onSubmit={handleSave}
            onCancel={() => setDrawer(null)}
            onDelete={drawer.interview ? () => setToDelete(drawer.interview) : undefined}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this interview?"
        message={toDelete ? `${toDelete.round} at ${toDelete.application?.company ?? 'this company'} will be removed permanently.` : ''}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
      <Toast notice={notice} />
    </>
  );
}
