import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { formatDate, formatTime, isOverdue, relativeDay } from '../lib/format';

/** The visual card. Also used as the floating preview while dragging. */
export function CardBody({ card, overlay = false }) {
  const overdue = isOverdue(card);
  return (
    <div
      className={`flex flex-col gap-g-sm rounded border bg-surface-container p-g-md text-left transition-colors duration-state ${
        overlay
          ? 'cursor-grabbing border-brand/60 shadow-2xl ring-1 ring-brand/40'
          : 'cursor-grab border-outline-variant/50 hover:border-outline'
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-title-md text-ink">{card.company}</p>
        <p className="truncate text-body-sm text-ink-variant">{card.role}</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-g-sm gap-y-1 text-body-sm text-ink-variant">
        <span>{card.jobType}</span>
        <span aria-hidden="true" className="text-outline">·</span>
        <span>{card.workMode}</span>
        {card.location && (
          <>
            <span aria-hidden="true" className="text-outline">·</span>
            <span className="truncate">{card.location}</span>
          </>
        )}
      </div>

      {(card.appliedDate || card.nextInterviewAt || overdue) && (
        <div className="flex flex-wrap items-center gap-g-xs">
          {card.nextInterviewAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-cyan-accent/15 px-2 py-0.5 text-label-md text-cyan-accent">
              <span className="icon text-[14px]" aria-hidden="true">event</span>
              {relativeDay(card.nextInterviewAt)}, {formatTime(card.nextInterviewAt)}
            </span>
          )}
          {overdue && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-container px-2 py-0.5 text-label-md text-warning-on">
              <span className="icon text-[14px]" aria-hidden="true">schedule</span>
              Follow up
            </span>
          )}
          {card.appliedDate && (
            <span className="ml-auto font-mono text-[11px] tabular-nums text-outline">{formatDate(card.appliedDate)}</span>
          )}
        </div>
      )}
    </div>
  );
}

export default function KanbanCard({ card, onOpen }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });

  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      aria-label={`${card.company}, ${card.role}. Press Space to pick up, Enter to open.`}
      onClick={() => onOpen(card)}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event); // Space starts a keyboard drag
        if (event.key === 'Enter') onOpen(card, { fromKeyboard: true });
      }}
      className={`touch-manipulation rounded ${isDragging ? 'opacity-30' : ''}`}
    >
      <CardBody card={card} />
    </div>
  );
}
