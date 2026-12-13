import { Link } from 'react-router-dom';

const STAGES = [
  { label: 'Wishlist', dot: 'bg-outline' },
  { label: 'Applied', dot: 'bg-brand' },
  { label: 'Assessment', dot: 'bg-warning' },
  { label: 'Interview', dot: 'bg-cyan-accent' },
  { label: 'Final round', dot: 'bg-indigo-accent' },
  { label: 'Offer', dot: 'bg-success' },
];

export function BrandMark({ className = '' }) {
  return (
    <Link to="/" className={`flex items-center gap-g-sm ${className}`} aria-label="Cadence home">
      <span className="flex h-8 w-8 items-center justify-center rounded bg-indigo-accent text-white">
        <span className="icon icon-fill" aria-hidden="true">deployed_code</span>
      </span>
      <span className="text-title-lg tracking-tight">Cadence</span>
    </Link>
  );
}

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-outline-variant/50 bg-surface-lowest p-g-xl lg:flex">
        <BrandMark />
        <div className="flex flex-col gap-g-lg">
          <h2 className="max-w-md text-balance text-headline-md text-ink">
            Every application, every stage, one calm view.
          </h2>
          <ul className="flex max-w-md flex-wrap gap-g-sm" aria-label="Pipeline stages">
            {STAGES.map((s) => (
              <li
                key={s.label}
                className="flex items-center gap-g-sm rounded-full border border-outline-variant/60 bg-surface-low px-3 py-1 text-label-md text-ink-variant"
              >
                <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-body-sm text-outline">Built for placement season.</p>
        <div
          className="pointer-events-none absolute -bottom-32 -right-32 h-80 w-80 rounded-full bg-indigo-accent/20 blur-3xl"
          aria-hidden="true"
        />
      </aside>

      <main className="flex items-center justify-center px-g-md py-g-xl">
        <div className="flex w-full max-w-sm flex-col gap-g-lg">
          <BrandMark className="lg:hidden" />
          <div className="flex flex-col gap-g-xs">
            <h1 className="text-headline-md text-ink">{title}</h1>
            <p className="text-body-md text-ink-variant">{subtitle}</p>
          </div>
          {children}
          <p className="text-body-md text-ink-variant">{footer}</p>
        </div>
      </main>
    </div>
  );
}
