import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { STATUS_STYLES } from '../lib/constants';
import KanbanCard from './KanbanCard';

export default function KanbanColumn({ status, cards, loading, onAdd, onOpen }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      aria-label={`${status}, ${cards.length} ${cards.length === 1 ? 'application' : 'applications'}`}
      className="flex max-h-[calc(100vh-17rem)] min-h-[200px] w-[280px] shrink-0 flex-col rounded-md border border-outline-variant/50 bg-surface-low"
    >
      <header className="flex items-center justify-between px-g-md py-g-sm">
        <div className="flex items-center gap-g-sm">
          <span className={`h-2 w-2 rounded-full ${STATUS_STYLES[status].dot}`} aria-hidden="true" />
          <h2 className="text-title-md text-ink">{status}</h2>
          <span className="rounded-full bg-surface-highest px-2 py-0.5 font-mono text-[11px] tabular-nums text-ink-variant">
            {cards.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAdd(status)}
          aria-label={`Add application to ${status}`}
          className="flex h-7 w-7 items-center justify-center rounded text-ink-variant transition-colors duration-state hover:bg-surface-container hover:text-ink"
        >
          <span className="icon text-[18px]" aria-hidden="true">add</span>
        </button>
      </header>

      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-g-sm overflow-y-auto px-g-sm pb-g-sm transition-colors duration-state ${
          isOver ? 'bg-brand-container/10' : ''
        }`}
      >
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCard key={card.id} card={card} onOpen={onOpen} />
          ))}
        </SortableContext>

        {loading && cards.length === 0 && (
          <div className="h-20 animate-pulse rounded bg-surface-container" aria-hidden="true" />
        )}
        {!loading && cards.length === 0 && (
          <p className="rounded border border-dashed border-outline-variant/60 px-g-md py-g-lg text-center text-body-sm text-outline">
            Drop a card here
          </p>
        )}
      </div>
    </section>
  );
}
