import { useState } from 'react';
import { SCORE_STYLES } from '../lib/constants';
import { formatDate } from '../lib/format';
import ScoreRing from './ScoreRing';

const SEVERITY = {
  high: { label: 'High', className: 'bg-rejected-container text-rejected-on' },
  medium: { label: 'Medium', className: 'bg-warning-container text-warning-on' },
  low: { label: 'Low', className: 'bg-surface-highest text-ink-variant' },
};

const SECTION_NAMES = { education: 'Education', skills: 'Skills', experience: 'Experience', projects: 'Projects', summary: 'Summary', achievements: 'Achievements', certifications: 'Certifications', activities: 'Activities' };
const CONTACT_NAMES = { email: 'Email', phone: 'Phone', linkedin: 'LinkedIn', github: 'GitHub' };

function Card({ title, subtitle, children, ...props }) {
  return (
    <section className="card flex flex-col gap-g-md p-g-lg" {...props}>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-title-lg text-ink">{title}</h3>
        {subtitle && <p className="text-body-sm text-ink-variant">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Check({ ok, children }) {
  return (
    <li className="flex items-center gap-g-sm text-body-md">
      <span className={`icon icon-fill text-[18px] ${ok ? 'text-success' : 'text-outline'}`} aria-hidden="true">{ok ? 'check_circle' : 'cancel'}</span>
      <span className={ok ? 'text-ink' : 'text-ink-variant'}>{children}</span>
      <span className="sr-only">{ok ? 'found' : 'not found'}</span>
    </li>
  );
}

function summaryLine(check) {
  const { issues } = check.result;
  const high = issues.filter((i) => i.severity === 'high').length;
  if (check.result.issues.some((i) => i.id === 'unreadable')) return 'This file has no readable text, so an applicant tracking system would see an empty page.';
  if (high === 0) return issues.length ? 'No serious problems. A few smaller improvements are listed below.' : 'No problems found.';
  return `${high} serious ${high === 1 ? 'problem' : 'problems'} to fix first.`;
}

export default function ResumeResult({ check, onRecheck, onDelete }) {
  const [showAll, setShowAll] = useState(false);
  const { result } = check;
  const style = SCORE_STYLES[check.label] ?? SCORE_STYLES.Poor;
  const issues = showAll ? result.issues : result.issues.slice(0, 6);
  const { keywords } = result;

  const groupedSkills = result.skills.reduce((groups, skill) => {
    (groups[skill.category] ??= []).push(skill.name);
    return groups;
  }, {});

  return (
    <div className="flex flex-col gap-g-lg" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-g-md">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="truncate text-headline-sm text-ink">{check.jobTitle || 'General check'}</h2>
          <p className="text-body-sm text-ink-variant">
            {check.fileName || 'Pasted text'} · {formatDate(check.createdAt)}
            {check.application && <> · {check.application.company}</>}
          </p>
        </div>
        <div className="flex gap-g-sm">
          <button type="button" onClick={onRecheck} className="flex items-center gap-g-xs rounded border border-outline-variant px-g-md py-2 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container">
            <span className="icon text-[18px]" aria-hidden="true">compare_arrows</span>
            Check against another job
          </button>
          <button type="button" onClick={onDelete} className="flex items-center gap-g-xs rounded px-g-sm py-2 text-label-lg text-ink-variant transition-colors duration-state hover:bg-rejected-container/40 hover:text-rejected" aria-label="Delete this check">
            <span className="icon text-[18px]" aria-hidden="true">delete</span>
          </button>
        </div>
      </div>

      {result.source?.type === 'latex' && (
        <p role="note" className="flex items-start gap-g-sm rounded border border-outline-variant/50 bg-surface-low px-g-md py-g-sm text-body-sm text-ink-variant">
          <span className="icon text-[18px] text-outline" aria-hidden="true">code</span>
          <span>
            Read from LaTeX source. The text was converted without compiling your file, so this approximates the PDF. For the closest result, also check the compiled PDF.
          </span>
        </p>
      )}

      <section className="card flex flex-col items-center gap-g-lg p-g-lg sm:flex-row" aria-label="Overall score">
        <ScoreRing score={check.score} label={check.label} />
        <div className="flex flex-1 flex-col gap-g-sm text-center sm:text-left">
          <span className={`self-center rounded-full px-3 py-1 text-label-lg sm:self-start ${style.badge}`}>{check.label}</span>
          <p className="text-body-md text-ink">{summaryLine(check)}</p>
          <dl className="mt-g-xs grid grid-cols-2 gap-g-md text-left sm:grid-cols-4">
            {[
              ['Words', result.stats.words],
              [result.stats.pagesKnown ? 'Pages' : 'Pages (est.)', result.stats.pages],
              ['Bullets', result.stats.bullets],
              ['With numbers', `${result.stats.metricPercent}%`],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-body-sm text-outline">{term}</dt>
                <dd className="font-mono text-title-md tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <Card title="Score breakdown" subtitle={result.usedJobDescription ? 'How each part contributed, with its share of the total.' : 'Add a job description to include a keyword match.'}>
        <ul className="flex flex-col gap-g-md">
          {result.categories.map((c) => {
            const s = SCORE_STYLES[c.score >= 85 ? 'Excellent' : c.score >= 70 ? 'Good' : c.score >= 50 ? 'Needs work' : 'Poor'];
            return (
              <li key={c.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-g-md">
                  <span className="text-body-md text-ink">{c.name} <span className="text-body-sm text-outline">({c.weight}% of score)</span></span>
                  <span className="font-mono text-mono-md tabular-nums text-ink">{c.score}/100</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-highest" role="presentation">
                  <div className={`h-full rounded-full transition-[width] duration-surface ease-surface ${s.bar}`} style={{ width: `${c.score}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="What to fix" subtitle={result.issues.length ? 'Most important first.' : undefined}>
        {result.issues.length === 0 ? (
          <p className="text-body-md text-ink-variant">Nothing to fix. This resume passes every check.</p>
        ) : (
          <>
            <ol className="flex flex-col gap-g-md">
              {issues.map((issue, i) => (
                <li key={`${issue.id}-${i}`} className="flex flex-col gap-1 rounded border border-outline-variant/40 bg-surface-container p-g-md">
                  <div className="flex items-start gap-g-sm">
                    <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-label-md ${SEVERITY[issue.severity].className}`}>
                      {SEVERITY[issue.severity].label}
                    </span>
                    <p className="text-body-md text-ink">{issue.message}</p>
                  </div>
                  <p className="text-body-sm text-ink-variant sm:pl-[3.9rem]">{issue.tip}</p>
                </li>
              ))}
            </ol>
            {result.issues.length > 6 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start rounded px-g-sm py-2 text-label-lg text-brand hover:bg-surface-container">
                {showAll ? 'Show fewer' : `Show all ${result.issues.length}`}
              </button>
            )}
          </>
        )}
      </Card>

      {keywords?.provided && !keywords.tooShort && (
        <Card title="Keyword match" subtitle={`${keywords.matchPercent}% of the skills and terms in the job description appear in your resume.`}>
          <div className="flex flex-col gap-g-md">
            <div>
              <h4 className="mb-g-sm text-label-lg text-ink">Found ({keywords.matched.length})</h4>
              <ul className="flex flex-wrap gap-g-sm">
                {keywords.matched.length === 0 && <li className="text-body-md text-ink-variant">None yet.</li>}
                {keywords.matched.map((k) => (
                  <li key={k.term} className="flex items-center gap-1 rounded-full bg-success-container px-2.5 py-1 text-label-md text-success-on">
                    <span className="icon icon-fill text-[14px]" aria-hidden="true">check</span>
                    {k.term}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="mb-g-sm text-label-lg text-ink">Missing ({keywords.missing.length})</h4>
              <ul className="flex flex-wrap gap-g-sm">
                {keywords.missing.length === 0 && <li className="text-body-md text-ink-variant">Nothing missing.</li>}
                {keywords.missing.map((k) => (
                  <li key={k.term} className="flex items-center gap-1 rounded-full bg-warning-container px-2.5 py-1 text-label-md text-warning-on">
                    {k.term}
                    {k.kind === 'skill' && <span className="text-[11px] opacity-80">{k.required ? '· asked for' : '· preferred'}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-body-sm text-outline">Add a missing keyword only if it is true. Claiming skills you do not have tends to show up in interviews.</p>
          </div>
        </Card>
      )}
      {keywords?.tooShort && (
        <Card title="Keyword match">
          <p className="text-body-md text-ink-variant">The job description had too few recognisable skills to compare against. Paste the full job posting, including requirements.</p>
        </Card>
      )}
      {!keywords && (
        <Card title="Keyword match">
          <p className="text-body-md text-ink-variant">Paste a job description to see which of its skills your resume is missing.</p>
          <button type="button" onClick={onRecheck} className="self-start rounded border border-outline-variant px-g-md py-2 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container">
            Add a job description
          </button>
        </Card>
      )}

      <div className="grid gap-g-lg sm:grid-cols-2">
        <Card title="Sections">
          <ul className="flex flex-col gap-g-sm">
            {['education', 'skills', 'experience', 'projects', 'summary', 'achievements'].map((name) => (
              <Check key={name} ok={result.sections.found.includes(name)}>{SECTION_NAMES[name]}</Check>
            ))}
          </ul>
        </Card>
        <Card title="Contact details">
          <ul className="flex flex-col gap-g-sm">
            {Object.entries(CONTACT_NAMES).map(([key, name]) => (
              <Check key={key} ok={result.contact[key]}>{name}</Check>
            ))}
          </ul>
        </Card>
      </div>

      {result.skills.length > 0 && (
        <Card title="Skills we found" subtitle="What an ATS would pick up from your resume.">
          <dl className="flex flex-col gap-g-md">
            {Object.entries(groupedSkills).map(([category, names]) => (
              <div key={category}>
                <dt className="mb-1 text-body-sm text-outline">{category}</dt>
                <dd className="flex flex-wrap gap-g-xs">
                  {names.map((n) => (
                    <span key={n} className="rounded-full bg-surface-highest px-2.5 py-1 text-label-md text-ink">{n}</span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
}
