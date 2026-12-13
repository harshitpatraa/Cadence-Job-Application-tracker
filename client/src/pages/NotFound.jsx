import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-g-md px-g-md text-center">
      <p className="font-mono text-mono-md text-brand">404</p>
      <h1 className="text-headline-md">This page does not exist</h1>
      <p className="text-body-md text-ink-variant">The link may be broken or the page may have moved.</p>
      <Link to="/" className="btn-primary">Back to dashboard</Link>
    </div>
  );
}
