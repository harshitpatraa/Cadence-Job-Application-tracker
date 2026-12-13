import { ACTIVE_STATUSES } from './constants';

// Dates are stored as UTC midnight, so format them in UTC to avoid showing the previous day.
export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** ISO string from the API -> value for <input type="date">. */
export const toInputDate = (iso) => (iso ? iso.slice(0, 10) : '');

/** Today's date in the user's own timezone, as YYYY-MM-DD. */
export const todayInput = () => new Date().toLocaleDateString('en-CA');

export function isOverdue(application) {
  if (!application.followUpDate || !ACTIVE_STATUSES.includes(application.status)) return false;
  return toInputDate(application.followUpDate) < todayInput();
}

// Date and time are shown in the viewer's own timezone.
export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export const formatTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

const pad = (n) => String(n).padStart(2, '0');

/** ISO string -> value for <input type="datetime-local"> in the viewer's timezone. */
export function toInputDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Tomorrow at 10:00 local, a sensible default for a new interview. */
export function defaultInterviewTime() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toInputDateTime(d.toISOString());
}

/** "Today", "Tomorrow", "In 3 days" or "2 days ago", based on calendar days in the viewer's timezone. */
export function relativeDay(iso) {
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOfDay(new Date(iso)) - startOfDay(new Date())) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return diff > 0 ? `In ${diff} days` : `${-diff} days ago`;
}
