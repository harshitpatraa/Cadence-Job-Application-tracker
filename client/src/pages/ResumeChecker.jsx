import { useCallback, useEffect, useRef, useState } from 'react';
import { getApplicationOptions } from '../api/applications';
import { parseApiError } from '../api/axios';
import { createResumeCheck, deleteResumeCheck, getResumeCheck, listResumeChecks, rescoreResumeCheck } from '../api/resume';
import ConfirmDialog from '../components/ConfirmDialog';
import ResumeForm from '../components/ResumeForm';
import ResumeResult from '../components/ResumeResult';
import Toast from '../components/Toast';
import { useNotice } from '../hooks/useNotice';
import { SCORE_STYLES } from '../lib/constants';
import { formatDate } from '../lib/format';

const summaryOf = (c) => ({ id: c.id, fileName: c.fileName, fileType: c.fileType, jobTitle: c.jobTitle, score: c.score, label: c.label, application: c.application, createdAt: c.createdAt });

export default function ResumeChecker() {
  const [options, setOptions] = useState([]);
  const [history, setHistory] = useState({ items: [], pagination: null });
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState(null);
  const [opening, setOpening] = useState('');
  const [rescoreOf, setRescoreOf] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, notify] = useNotice();
  const resultsRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getApplicationOptions(controller.signal).then(setOptions).catch(() => {});
    listResumeChecks({ limit: 10 }, controller.signal)
      .then((data) => setHistory(data))
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setHistoryError(parseApiError(err).message);
      })
      .finally(() => setLoadingHistory(false));
    return () => controller.abort();
  }, []);

  const showResults = useCallback(() => {
    // On narrow screens the results sit below the form, so bring them into view.
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, []);

  const handleSubmit = async ({ mode, file, text, jobTitle, jobDescription, application }) => {
    let check;
    if (mode === 'saved') {
      check = await rescoreResumeCheck(rescoreOf.id, { jobTitle, jobDescription, application });
    } else {
      const form = new FormData();
      if (mode === 'upload') form.append('resume', file);
      else form.append('text', text);
      if (jobTitle) form.append('jobTitle', jobTitle);
      if (jobDescription) form.append('jobDescription', jobDescription);
      if (application) form.append('application', application);
      check = await createResumeCheck(form);
    }
    setSelected(check);
    setRescoreOf(null);
    setHistory((h) => ({
      items: [summaryOf(check), ...h.items],
      pagination: h.pagination ? { ...h.pagination, total: h.pagination.total + 1 } : h.pagination,
    }));
    notify(`Resume checked: ${check.score}/100`);
    showResults();
  };

  const open = async (id) => {
    if (selected?.id === id) return showResults();
    setOpening(id);
    try {
      setSelected(await getResumeCheck(id));
      setRescoreOf(null);
      showResults();
    } catch (err) {
      notify(parseApiError(err).message, 'error');
    } finally {
      setOpening('');
    }
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await listResumeChecks({ limit: 10, page: history.pagination.page + 1 });
      setHistory((h) => ({ items: [...h.items, ...next.items], pagination: next.pagination }));
    } catch (err) {
      notify(parseApiError(err).message, 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteResumeCheck(toDelete.id);
      setHistory((h) => ({
        items: h.items.filter((c) => c.id !== toDelete.id),
        pagination: h.pagination ? { ...h.pagination, total: Math.max(h.pagination.total - 1, 0) } : h.pagination,
      }));
      if (selected?.id === toDelete.id) setSelected(null);
      if (rescoreOf?.id === toDelete.id) setRescoreOf(null);
      setToDelete(null);
      notify('Check deleted');
    } catch (err) {
      setToDelete(null);
      notify(parseApiError(err).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const startRecheck = () => {
    setRescoreOf(selected);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remaining = history.pagination ? history.pagination.total - history.items.length : 0;

  return (
    <>
      <div className="flex flex-col gap-g-xs">
        <h1 className="text-headline-lg-m lg:text-headline-lg">Resume checker</h1>
        <p className="text-body-md text-ink-variant">See how an applicant tracking system reads your resume, and how closely it matches a job.</p>
      </div>

      <p role="note" className="flex items-start gap-g-sm rounded border border-outline-variant/50 bg-surface-low px-g-md py-g-sm text-body-sm text-ink-variant">
        <span className="icon text-[18px] text-outline" aria-hidden="true">info</span>
        <span>This is an estimate based on common ATS checks. Companies use different software, so treat the score as a guide to fixable problems, not a guarantee.</span>
      </p>

      <div className="grid items-start gap-g-lg xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-g-lg">
          <ResumeForm options={options} savedCheck={rescoreOf} onLeaveSaved={() => setRescoreOf(null)} onSubmit={handleSubmit} />

          <section className="card flex flex-col" aria-labelledby="history-heading">
            <h2 id="history-heading" className="px-g-lg py-g-md text-title-lg text-ink">Previous checks</h2>
            {loadingHistory && <div className="mx-g-lg mb-g-lg h-16 animate-pulse rounded bg-surface-highest" aria-hidden="true" />}
            {historyError && <p role="alert" className="px-g-lg pb-g-lg text-body-md text-error">{historyError}</p>}
            {!loadingHistory && !historyError && history.items.length === 0 && (
              <p className="border-t border-outline-variant/50 px-g-lg py-g-md text-body-md text-ink-variant">Your checks will be listed here.</p>
            )}
            {history.items.length > 0 && (
              <ul className="divide-y divide-outline-variant/30 border-t border-outline-variant/50">
                {history.items.map((c) => (
                  <li key={c.id} className={`flex items-center gap-g-sm px-g-md py-2 ${selected?.id === c.id ? 'bg-brand-container/15' : ''}`}>
                    <button type="button" onClick={() => open(c.id)} aria-current={selected?.id === c.id} disabled={opening === c.id} className="flex min-w-0 flex-1 items-center gap-g-md rounded p-g-sm text-left transition-colors duration-state hover:bg-surface-container">
                      <span className={`flex h-10 w-12 shrink-0 items-center justify-center rounded font-mono text-title-md tabular-nums ${SCORE_STYLES[c.label]?.badge ?? ''}`}>
                        {c.score}
                        <span className="sr-only"> out of 100, {c.label}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-label-lg text-ink">{c.jobTitle || c.fileName || 'Pasted text'}</span>
                        <span className="block truncate text-body-sm text-ink-variant">
                          {c.jobTitle && c.fileName ? `${c.fileName} · ` : ''}{formatDate(c.createdAt)}
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => setToDelete(c)} aria-label={`Delete check from ${formatDate(c.createdAt)}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-ink-variant transition-colors duration-state hover:bg-surface-high hover:text-rejected">
                      <span className="icon text-[18px]" aria-hidden="true">delete</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {remaining > 0 && (
              <button type="button" onClick={loadMore} disabled={loadingMore} className="border-t border-outline-variant/50 px-g-lg py-g-md text-left text-label-lg text-brand hover:bg-surface-container disabled:opacity-60">
                {loadingMore ? 'Loading' : `Show ${remaining} more`}
              </button>
            )}
          </section>
        </div>

        <div ref={resultsRef} className="scroll-mt-24">
          {selected ? (
            <ResumeResult check={selected} onRecheck={startRecheck} onDelete={() => setToDelete(selected)} />
          ) : (
            <section className="card flex flex-col gap-g-md p-g-lg">
              <div className="flex items-center gap-g-md">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-container/25 text-brand">
                  <span className="icon" aria-hidden="true">fact_check</span>
                </span>
                <h2 className="text-headline-sm text-ink">Your results will appear here</h2>
              </div>
              <p className="text-body-md text-ink-variant">Add your resume and, if you have one, the job description. You will get a score out of 100 and a list of fixes, covering:</p>
              <ul className="flex flex-col gap-g-sm text-body-md text-ink-variant">
                {[
                  'Whether the text can be read at all (scans and pictures cannot). LaTeX source (.tex) is converted to text first',
                  'The sections ATS software expects: Education, Skills, Experience or Projects',
                  'Contact details, LinkedIn and GitHub links',
                  'Bullets that start with a strong verb and show results with numbers',
                  'Length and layout',
                  'Which skills from the job description are missing from your resume',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-g-sm">
                    <span className="icon mt-0.5 text-[18px] text-brand" aria-hidden="true">check</span>
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this check?"
        message="The score and the resume text saved with it will be removed permanently."
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
      <Toast notice={notice} />
    </>
  );
}
