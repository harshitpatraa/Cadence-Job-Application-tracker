import { useCallback, useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  createApplication,
  deleteApplication,
  listApplications,
  notifyApplicationsChanged,
  updateApplication,
} from '../api/applications';
import { parseApiError } from '../api/axios';
import ApplicationForm from '../components/ApplicationForm';
import ConfirmDialog from '../components/ConfirmDialog';
import Drawer from '../components/Drawer';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { JOB_TYPES, PAGE_SIZES, SORT_FIELDS, STATUSES } from '../lib/constants';
import { formatDate, isOverdue } from '../lib/format';

const selectClass = 'rounded border border-outline-variant bg-surface-low px-g-md py-3 text-body-md text-ink hover:border-outline focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30';

function SortHeader({ field, label, sortBy, sortDir, onSort }) {
  const active = sortBy === field;
  return (
    <th scope="col" aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-g-md py-3 font-medium">
      <button type="button" onClick={() => onSort(field)} className="flex items-center gap-1 hover:text-ink">
        {label}
        <span className={`icon text-[16px] ${active ? 'text-brand' : 'opacity-0'}`} aria-hidden="true">
          {sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
        </span>
      </button>
    </th>
  );
}

function SkeletonRows() {
  return Array.from({ length: 5 }, (_, i) => (
    <tr key={i} className="border-b border-outline-variant/30">
      {Array.from({ length: 7 }, (_, j) => (
        <td key={j} className="px-g-md py-4">
          <div className="h-4 animate-pulse rounded bg-surface-highest" style={{ width: j === 0 ? '70%' : '55%' }} />
        </td>
      ))}
    </tr>
  ));
}

export default function Applications() {
  const { stats } = useOutletContext();
  const [params, setParams] = useSearchParams();

  // Filters live in the URL so a refresh, back button or shared link keeps the same view.
  const q = params.get('q') || '';
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : '';
  const jobType = JOB_TYPES.includes(params.get('jobType')) ? params.get('jobType') : '';
  const sortBy = SORT_FIELDS.includes(params.get('sortBy')) ? params.get('sortBy') : 'updatedAt';
  const sortDir = params.get('sortDir') === 'asc' ? 'asc' : 'desc';
  const page = Math.max(parseInt(params.get('page') || '1', 10) || 1, 1);
  const requestedLimit = Number(params.get('limit'));
  const limit = PAGE_SIZES.includes(requestedLimit) ? requestedLimit : 10;
  const hasFilters = Boolean(q || status || jobType);

  const updateParams = useCallback(
    (patch, { keepPage = false } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value == null) next.delete(key);
            else next.set(key, String(value));
          });
          if (!keepPage) next.delete('page');
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const [search, setSearch] = useState(q);
  const debouncedSearch = useDebouncedValue(search, 300);
  useEffect(() => {
    if (debouncedSearch.trim() !== q) updateParams({ q: debouncedSearch.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const [data, setData] = useState({ items: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listApplications(
      { page, limit, sortBy, sortDir, q: q || undefined, status: status || undefined, jobType: jobType || undefined },
      controller.signal
    )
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
  }, [page, limit, sortBy, sortDir, q, status, jobType, reloadTick]);

  // If the current page no longer exists (for example after deleting the last row), step back.
  useEffect(() => {
    const totalPages = data.pagination?.totalPages;
    if (!loading && totalPages && page > totalPages) updateParams({ page: totalPages }, { keepPage: true });
  }, [data.pagination, loading, page, updateParams]);

  const refresh = () => {
    setReloadTick((t) => t + 1);
    notifyApplicationsChanged();
  };

  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const [drawer, setDrawer] = useState(null); // { application } where application is null when adding
  useEffect(() => {
    if (params.get('new')) {
      setDrawer({ application: null });
      updateParams({ new: '' }, { keepPage: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (payload) => {
    const editing = drawer.application;
    if (editing) await updateApplication(editing.id, payload);
    else await createApplication(payload);
    setDrawer(null);
    setNotice(editing ? 'Changes saved' : 'Application added');
    refresh();
  };

  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteApplication(toDelete.id);
      setToDelete(null);
      setNotice('Application deleted');
      refresh();
    } catch (err) {
      setToDelete(null);
      setError(parseApiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) updateParams({ sortDir: sortDir === 'asc' ? 'desc' : 'asc' });
    else updateParams({ sortBy: field, sortDir: field === 'company' || field === 'role' ? 'asc' : 'desc' });
  };

  const clearFilters = () => {
    setSearch('');
    updateParams({ q: '', status: '', jobType: '' });
  };

  const { items, pagination } = data;
  const totalAll = stats?.total;
  const isEmpty = !loading && !error && items.length === 0;
  const iconButton = 'flex h-8 w-8 items-center justify-center rounded text-ink-variant transition-colors duration-state hover:bg-surface-high hover:text-ink';

  return (
    <>
      <div className="flex flex-col gap-g-md sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-g-xs">
          <h1 className="text-headline-lg-m lg:text-headline-lg">Applications</h1>
          <p className="text-body-md text-ink-variant">
            {totalAll == null ? 'Every role you are tracking.' : `${totalAll} ${totalAll === 1 ? 'application' : 'applications'} tracked.`}
          </p>
        </div>
        <button type="button" className="btn-primary self-start sm:self-auto" onClick={() => setDrawer({ application: null })}>
          <span className="icon" aria-hidden="true">add</span>
          Add application
        </button>
      </div>

      <div className="flex flex-col gap-g-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <span className="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline" aria-hidden="true">search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, role or location"
            aria-label="Search applications"
            className="input pl-10"
          />
        </div>
        <select aria-label="Filter by stage" value={status} onChange={(e) => updateParams({ status: e.target.value })} className={selectClass}>
          <option value="">All stages</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Filter by type" value={jobType} onChange={(e) => updateParams({ jobType: e.target.value })} className={selectClass}>
          <option value="">All types</option>
          {JOB_TYPES.map((s) => <option key={s}>{s}</option>)}
        </select>
        {hasFilters && (
          <button type="button" onClick={clearFilters} className="flex items-center gap-g-xs rounded px-g-sm py-3 text-label-lg text-brand hover:bg-surface-container">
            <span className="icon" aria-hidden="true">filter_alt_off</span>
            Clear
          </button>
        )}
      </div>

      <section className="card overflow-hidden" aria-label="Applications table" aria-busy={loading}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-body-md">
            <thead className="border-b border-outline-variant/50 bg-surface-container text-label-md text-ink-variant">
              <tr>
                <SortHeader field="company" label="Company and role" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="status" label="Stage" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <th scope="col" className="px-g-md py-3 font-medium">Type</th>
                <th scope="col" className="px-g-md py-3 font-medium">Location</th>
                <SortHeader field="appliedDate" label="Applied" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <th scope="col" className="px-g-md py-3 font-medium">Follow up</th>
                <th scope="col" className="px-g-md py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className={loading && items.length > 0 ? 'opacity-60 transition-opacity' : ''}>
              {loading && items.length === 0 && <SkeletonRows />}
              {items.map((a) => (
                <tr key={a.id} className="border-b border-outline-variant/30 transition-colors duration-state last:border-0 hover:bg-surface-container/60">
                  <td className="px-g-md py-3">
                    <button type="button" onClick={() => setDrawer({ application: a })} className="rounded text-left">
                      <span className="block text-title-md text-ink">{a.company}</span>
                      <span className="block text-body-sm text-ink-variant">{a.role}</span>
                    </button>
                  </td>
                  <td className="px-g-md py-3"><StatusBadge status={a.status} /></td>
                  <td className="whitespace-nowrap px-g-md py-3 text-ink-variant">
                    {a.jobType}
                    <span className="block text-body-sm text-outline">{a.workMode}</span>
                  </td>
                  <td className="px-g-md py-3 text-ink-variant">{a.location || '—'}</td>
                  <td className="whitespace-nowrap px-g-md py-3 font-mono text-mono-md tabular-nums text-ink-variant">{formatDate(a.appliedDate)}</td>
                  <td className="whitespace-nowrap px-g-md py-3 font-mono text-mono-md tabular-nums">
                    {isOverdue(a) ? (
                      <span className="inline-flex items-center gap-1 text-warning">
                        <span className="icon text-[16px]" aria-hidden="true">schedule</span>
                        {formatDate(a.followUpDate)}
                        <span className="sr-only"> (overdue)</span>
                      </span>
                    ) : (
                      <span className="text-ink-variant">{formatDate(a.followUpDate)}</span>
                    )}
                  </td>
                  <td className="px-g-md py-3">
                    <div className="flex items-center justify-end gap-g-xs">
                      {a.link && (
                        <a href={a.link} target="_blank" rel="noopener noreferrer" className={iconButton} aria-label={`Open job link for ${a.company}`}>
                          <span className="icon text-[18px]" aria-hidden="true">open_in_new</span>
                        </a>
                      )}
                      <button type="button" className={iconButton} onClick={() => setDrawer({ application: a })} aria-label={`Edit ${a.company} ${a.role}`}>
                        <span className="icon text-[18px]" aria-hidden="true">edit</span>
                      </button>
                      <button type="button" className={`${iconButton} hover:text-rejected`} onClick={() => setToDelete(a)} aria-label={`Delete ${a.company} ${a.role}`}>
                        <span className="icon text-[18px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error && (
          <div role="alert" className="flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
            <span className="icon text-error" aria-hidden="true">cloud_off</span>
            <p className="text-body-md text-ink-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={() => setReloadTick((t) => t + 1)}>Try again</button>
          </div>
        )}

        {isEmpty && !hasFilters && (
          <div className="flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-container/25 text-brand">
              <span className="icon" aria-hidden="true">add_task</span>
            </span>
            <div className="flex max-w-sm flex-col gap-g-xs">
              <h2 className="text-headline-sm text-ink">No applications yet</h2>
              <p className="text-body-md text-ink-variant">Add the first role you are applying to and track it through every stage.</p>
            </div>
            <button type="button" className="btn-primary" onClick={() => setDrawer({ application: null })}>
              <span className="icon" aria-hidden="true">add</span>
              Add application
            </button>
          </div>
        )}

        {isEmpty && hasFilters && (
          <div className="flex flex-col items-center gap-g-md px-g-lg py-12 text-center">
            <span className="icon text-outline" aria-hidden="true">search_off</span>
            <div className="flex max-w-sm flex-col gap-g-xs">
              <h2 className="text-headline-sm text-ink">No matches</h2>
              <p className="text-body-md text-ink-variant">Nothing fits these filters. Try a different search or clear them.</p>
            </div>
            <button type="button" onClick={clearFilters} className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink hover:bg-surface-container">
              Clear filters
            </button>
          </div>
        )}

        {pagination && pagination.total > 0 && (
          <Pagination
            pagination={pagination}
            onPage={(p) => updateParams({ page: p }, { keepPage: true })}
            onLimit={(l) => updateParams({ limit: l })}
          />
        )}
      </section>

      <Drawer open={Boolean(drawer)} title={drawer?.application ? 'Edit application' : 'Add application'} onClose={() => setDrawer(null)}>
        {drawer && (
          <ApplicationForm
            key={drawer.application?.id || 'new'}
            application={drawer.application}
            onSubmit={handleSave}
            onCancel={() => setDrawer(null)}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this application?"
        message={toDelete ? `${toDelete.company} (${toDelete.role}) will be removed permanently.` : ''}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />

      {notice && (
        <div role="status" className="animate-modal fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-g-sm rounded-full border border-outline-variant/60 bg-surface-high px-g-md py-2 text-label-lg text-ink shadow-xl">
          <span className="icon icon-fill text-success" aria-hidden="true">check_circle</span>
          {notice}
        </div>
      )}
    </>
  );
}
