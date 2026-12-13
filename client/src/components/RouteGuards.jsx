import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface" role="status" aria-live="polite">
      <span className="icon animate-spin text-brand" aria-hidden="true">progress_activity</span>
      <span className="sr-only">Loading your workspace</span>
    </div>
  );
}

/** Renders child routes only for signed-in users; otherwise redirects to /login and remembers where they were going. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <Splash />;
  if (status === 'unauthenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Keeps signed-in users away from login and register. */
export function PublicOnlyRoute() {
  const { status } = useAuth();

  if (status === 'loading') return <Splash />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
