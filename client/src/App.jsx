import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppShell from './components/AppShell';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import Dashboard from './pages/Dashboard';
import ForgotPassword from './pages/ForgotPassword';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';

// Heavier pages load when first opened, which keeps the first screen quick.
const Analytics = lazy(() => import('./pages/Analytics'));
const Applications = lazy(() => import('./pages/Applications'));
const Board = lazy(() => import('./pages/Board'));
const Interviews = lazy(() => import('./pages/Interviews'));
const ResumeChecker = lazy(() => import('./pages/ResumeChecker'));
const Settings = lazy(() => import('./pages/Settings'));

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* Open to everyone: a reset link must work even if someone is signed in on this browser. */}
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="applications" element={<Applications />} />
          <Route path="board" element={<Board />} />
          <Route path="interviews" element={<Interviews />} />
          <Route path="resume" element={<ResumeChecker />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
