import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApplicationStats } from '../hooks/useApplicationStats';
import { WEEKLY_GOAL } from '../lib/constants';
import { BrandMark } from './AuthLayout';

// Pages that don't exist yet are shown disabled so the shell matches the Cadence design.
const NAV = [
  { label: 'Dashboard', icon: 'dashboard', to: '/' },
  { label: 'Applications', icon: 'work_outline', to: '/applications', countKey: 'total' },
  { label: 'Kanban board', icon: 'view_kanban', to: '/board' },
  { label: 'Interviews', icon: 'video_call', to: '/interviews', countKey: 'upcomingInterviews' },
  { label: 'Resume checker', icon: 'fact_check', to: '/resume' },
  { label: 'Analytics', icon: 'bar_chart', to: '/analytics' },
  { label: 'Settings', icon: 'settings', to: '/settings' },
];

const itemBase =
  'flex items-center gap-g-sm rounded px-g-sm py-g-sm text-label-lg transition-colors duration-state';

function NavItem({ item, count }) {
  if (!item.to) {
    return (
      <span
        aria-disabled="true"
        title="Coming soon"
        className={`${itemBase} cursor-not-allowed text-outline/70`}
      >
        <span className="icon" aria-hidden="true">{item.icon}</span>
        {item.label}
        <span className="ml-auto rounded-full bg-surface-container px-2 py-0.5 text-[10px] uppercase tracking-wide text-outline">
          Soon
        </span>
      </span>
    );
  }
  return (
    <NavLink
      to={item.to}
      end
      className={({ isActive }) =>
        `${itemBase} ${
          isActive
            ? 'border border-brand/30 bg-brand-container/25 text-brand'
            : 'text-ink-variant hover:bg-surface-container hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`icon ${isActive ? 'icon-fill' : ''}`} aria-hidden="true">{item.icon}</span>
          {item.label}
          {count != null && (
            <span className="ml-auto font-mono text-mono-md tabular-nums text-ink-variant">{count}</span>
          )}
        </>
      )}
    </NavLink>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const location = useLocation();
  const { stats } = useApplicationStats();
  const weeklyDone = stats?.appliedThisWeek ?? 0;
  const goalPercent = Math.min((weeklyDone / WEEKLY_GOAL) * 100, 100);
  const remaining = Math.max(WEEKLY_GOAL - weeklyDone, 0);

  useEffect(() => setOpen(false), [location.pathname]);

  const initials = user?.name
    ?.split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <div className="flex min-h-screen bg-surface">
      {open && (
        <div
          className="fixed inset-0 z-30 bg-surface-lowest/80 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        className={`fixed top-0 left-0 z-40 flex h-screen w-64 flex-col justify-between border-r border-outline-variant/50 bg-surface-lowest/95 p-g-md backdrop-blur-xl transition-transform duration-surface ease-surface lg:sticky lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-g-lg">
          <div className="flex items-center justify-between px-g-sm pt-g-xs">
            <BrandMark />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded text-ink-variant hover:bg-surface-container lg:hidden"
            >
              <span className="icon" aria-hidden="true">close</span>
            </button>
          </div>
          <nav aria-label="Primary" className="flex flex-col gap-g-xs">
            {NAV.map((item) => (
              <NavItem key={item.label} item={item} count={item.countKey ? stats?.[item.countKey] : null} />
            ))}
          </nav>
        </div>

        <div className="card flex flex-col gap-g-sm p-g-md">
          <div className="flex items-center justify-between">
            <span className="text-label-md text-ink">Weekly goal</span>
            <span className="font-mono text-label-md tabular-nums text-cyan-accent">{weeklyDone} / {WEEKLY_GOAL}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-highest">
            <div className="h-full rounded-full bg-indigo-accent transition-[width] duration-surface ease-surface" style={{ width: `${goalPercent}%` }} />
          </div>
          <p className="text-body-sm text-ink-variant">
            {remaining === 0 ? 'Goal reached this week. Nice work.' : `${remaining} more ${remaining === 1 ? 'application' : 'applications'} to hit your target.`}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-g-md border-b border-outline-variant/50 bg-surface/80 px-g-md py-g-sm backdrop-blur-xl lg:px-g-lg">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-controls="app-sidebar"
            aria-expanded={open}
            className="flex h-9 w-9 items-center justify-center rounded text-ink-variant hover:bg-surface-container lg:hidden"
          >
            <span className="icon" aria-hidden="true">menu</span>
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-g-md">
            <div className="hidden text-right sm:block">
              <p className="text-label-lg leading-tight text-ink">{user?.name}</p>
              <p className="text-body-sm text-outline">{user?.email}</p>
            </div>
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-container text-label-md text-brand-on-container"
              aria-hidden="true"
            >
              {initials}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="flex items-center gap-g-xs rounded px-g-sm py-g-sm text-label-lg text-ink-variant transition-colors duration-state hover:bg-surface-container hover:text-ink disabled:opacity-60"
            >
              <span className="icon" aria-hidden="true">logout</span>
              <span className="hidden sm:inline">{signingOut ? 'Signing out' : 'Sign out'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-g-lg px-g-md py-g-lg lg:px-g-lg">
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center py-24" role="status" aria-live="polite">
                <span className="icon animate-spin text-brand" aria-hidden="true">progress_activity</span>
                <span className="sr-only">Loading</span>
              </div>
            }
          >
            <Outlet context={{ stats }} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
