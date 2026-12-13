import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getBoard, moveApplication, notifyApplicationsChanged } from '../api/applications';
import { parseApiError } from '../api/axios';
import ApplicationDrawer from '../components/ApplicationDrawer';
import { CardBody } from '../components/KanbanCard';
import KanbanColumn from '../components/KanbanColumn';
import Toast from '../components/Toast';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useNotice } from '../hooks/useNotice';
import { JOB_TYPES, STATUSES } from '../lib/constants';

const emptyColumns = () => Object.fromEntries(STATUSES.map((s) => [s, []]));

const selectClass = 'rounded border border-outline-variant bg-surface-low px-g-md py-3 text-body-md text-ink hover:border-outline focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30';

/** The cards directly above and below a card in its column. These are what the server needs to order it. */
function neighbours(columns, status, id) {
  const list = columns[status];
  const index = list.findIndex((c) => c.id === id);
  return { prevId: list[index - 1]?.id ?? null, nextId: list[index + 1]?.id ?? null };
}

export default function Board() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const jobType = JOB_TYPES.includes(params.get('jobType')) ? params.get('jobType') : '';

  const setFilter = useCallback(
    (patch) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  const [search, setSearch] = useState(q);
  const debouncedSearch = useDebouncedValue(search, 300);
  useEffect(() => {
    if (debouncedSearch.trim() !== q) setFilter({ q: debouncedSearch.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const [columns, setColumns] = useState(emptyColumns);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [notice, notify] = useNotice();

  const draggingRef = useRef(false);
  const [activeCard, setActiveCard] = useState(null);
  const dragStart = useRef(null);
  const lastDragEnd = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    getBoard({ q: q || undefined, jobType: jobType || undefined }, controller.signal)
      .then((data) => {
        if (draggingRef.current) return; // never replace the board under the user's finger
        setColumns({ ...emptyColumns(), ...data.columns });
        setLoaded(true);
      })
      .catch((err) => {
        if (err.code === 'ERR_CANCELED') return;
        setError(parseApiError(err).message);
        setLoaded(true);
      });
    return () => controller.abort();
  }, [q, jobType, reloadTick]);

  const reload = () => setReloadTick((t) => t + 1);

  const findContainer = (id, cols = columns) =>
    id in cols ? id : STATUSES.find((s) => cols[s].some((c) => c.id === id));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    })
  );

  const handleDragStart = ({ active }) => {
    const status = findContainer(active.id);
    const card = columns[status].find((c) => c.id === active.id);
    draggingRef.current = true;
    dragStart.current = { status, ...neighbours(columns, status, active.id), columns };
    setActiveCard(card);
  };

  // While dragging over another column, move the card into it so the column opens a gap.
  const handleDragOver = ({ active, over }) => {
    if (!over) return;
    const from = findContainer(active.id);
    const to = findContainer(over.id);
    if (!from || !to || from === to) return;

    setColumns((prev) => {
      const source = prev[from];
      const target = prev[to];
      const moving = source.find((c) => c.id === active.id);
      if (!moving) return prev;

      let index;
      if (over.id in prev) {
        index = target.length; // hovering the column itself: go to the bottom
      } else {
        const overIndex = target.findIndex((c) => c.id === over.id);
        const below = active.rect.current.translated && active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
        index = overIndex + (below ? 1 : 0);
      }

      return {
        ...prev,
        [from]: source.filter((c) => c.id !== active.id),
        [to]: [...target.slice(0, index), { ...moving, status: to }, ...target.slice(index)],
      };
    });
  };

  const finishDrag = () => {
    draggingRef.current = false;
    setActiveCard(null);
    lastDragEnd.current = Date.now();
    const start = dragStart.current;
    dragStart.current = null;
    return start;
  };

  const handleDragCancel = () => {
    const start = finishDrag();
    if (start) setColumns(start.columns);
  };

  const handleDragEnd = ({ active, over }) => {
    const start = finishDrag();
    if (!start) return;
    if (!over) {
      setColumns(start.columns);
      return;
    }

    let next = columns;
    const container = findContainer(active.id);
    const overContainer = findContainer(over.id);
    if (container && container === overContainer) {
      const list = columns[container];
      const oldIndex = list.findIndex((c) => c.id === active.id);
      const newIndex = over.id in columns ? list.length - 1 : list.findIndex((c) => c.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        next = { ...columns, [container]: arrayMove(list, oldIndex, newIndex) };
        setColumns(next);
      }
    }

    const status = findContainer(active.id, next);
    const { prevId, nextId } = neighbours(next, status, active.id);
    const unchanged = status === start.status && prevId === start.prevId && nextId === start.nextId;
    if (unchanged) return;

    moveApplication(active.id, { status, prevId, nextId })
      .then((updated) => {
        // Keep the card's board-only fields (next interview) and take the saved values from the server.
        setColumns((prev) => ({
          ...prev,
          [status]: prev[status].map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
        }));
        notifyApplicationsChanged();
        if (status !== start.status) notify(`Moved to ${status}`);
      })
      .catch((err) => {
        notify(parseApiError(err).message, 'error');
        reload(); // the server is the source of truth, so go back to what it has
      });
  };

  const nameOf = (id) => {
    const status = findContainer(id);
    return status ? columns[status].find((c) => c.id === id)?.company ?? 'Card' : 'Card';
  };
  const announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} is over ${findContainer(over.id) ?? 'the board'}.` : undefined),
    onDragEnd: ({ active, over }) => (over ? `${nameOf(active.id)} was dropped in ${findContainer(over.id)}.` : `${nameOf(active.id)} was returned.`),
    onDragCancel: ({ active }) => `Move cancelled. ${nameOf(active.id)} returned to its place.`,
  };

  const [drawer, setDrawer] = useState(null);
  const openCard = (card) => {
    if (Date.now() - lastDragEnd.current < 250) return; // the click that ends a drag is not an "open"
    setDrawer({ application: card });
  };

  const afterChange = (message) => {
    setDrawer(null);
    notify(message);
    reload();
    notifyApplicationsChanged();
  };

  const total = STATUSES.reduce((n, s) => n + columns[s].length, 0);
  const hasFilters = Boolean(q || jobType);

  return (
    <>
      <div className="flex flex-col gap-g-md sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-g-xs">
          <h1 className="text-headline-lg-m lg:text-headline-lg">Kanban board</h1>
          <p className="text-body-md text-ink-variant">Drag cards between stages. The order is saved automatically.</p>
        </div>
        <button type="button" className="btn-primary self-start sm:self-auto" onClick={() => setDrawer({ application: null })}>
          <span className="icon" aria-hidden="true">add</span>
          Add application
        </button>
      </div>

      <div className="flex flex-col gap-g-sm sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-md">
          <span className="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline" aria-hidden="true">search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, role or location"
            aria-label="Search the board"
            className="input pl-10"
          />
        </div>
        <select aria-label="Filter by type" value={jobType} onChange={(e) => setFilter({ jobType: e.target.value })} className={selectClass}>
          <option value="">All types</option>
          {JOB_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter({ q: '', jobType: '' });
            }}
            className="flex items-center gap-g-xs rounded px-g-sm py-3 text-label-lg text-brand hover:bg-surface-container"
          >
            <span className="icon" aria-hidden="true">filter_alt_off</span>
            Clear
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="card flex flex-col items-center gap-g-md px-g-lg py-10 text-center">
          <span className="icon text-error" aria-hidden="true">cloud_off</span>
          <p className="text-body-md text-ink-variant">{error}</p>
          <button type="button" className="btn-primary" onClick={reload}>Try again</button>
        </div>
      )}

      {loaded && !error && total === 0 && !hasFilters && (
        <p className="card px-g-lg py-g-md text-body-md text-ink-variant">
          Nothing on the board yet. Use the + on any column, or Add application, to create your first card.
        </p>
      )}
      {loaded && !error && total === 0 && hasFilters && (
        <p className="card px-g-lg py-g-md text-body-md text-ink-variant">No applications match these filters.</p>
      )}

      {!error && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
          accessibility={{ announcements }}
        >
          <div className="-mx-g-md flex items-start gap-g-md overflow-x-auto px-g-md pb-g-md lg:-mx-g-lg lg:px-g-lg">
            {STATUSES.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                cards={columns[status]}
                loading={!loaded}
                onAdd={(s) => setDrawer({ application: null, defaultStatus: s })}
                onOpen={openCard}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180 }}>
            {activeCard ? <CardBody card={activeCard} overlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <ApplicationDrawer
        state={drawer}
        onClose={() => setDrawer(null)}
        onSaved={afterChange}
        onDeleted={afterChange}
        onError={(message) => notify(message, 'error')}
      />
      <Toast notice={notice} />
    </>
  );
}
