import { useId, useState } from 'react';
import { parseApiError } from '../api/axios';
import { JOB_DESCRIPTION_MAX, RESUME_EXTENSIONS, RESUME_MAX_BYTES, RESUME_TEXT_MAX } from '../lib/constants';
import { formatDate } from '../lib/format';
import Field from './Field';

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1);

function checkFile(file) {
  const name = file.name.toLowerCase();
  if (!RESUME_EXTENSIONS.some((ext) => name.endsWith(ext))) return 'Choose a PDF, DOCX, TEX or TXT file.';
  if (file.size > RESUME_MAX_BYTES) return `That file is ${megabytes(file.size)} MB. The limit is 5 MB.`;
  if (file.size === 0) return 'That file is empty.';
  return '';
}

export default function ResumeForm({ options, savedCheck, onLeaveSaved, onSubmit }) {
  const fileId = useId();
  const [tab, setTab] = useState('upload');
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [text, setText] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [application, setApplication] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const mode = savedCheck ? 'saved' : tab;

  const chooseFile = (picked) => {
    if (!picked) return;
    const problem = checkFile(picked);
    setError(problem);
    setFile(problem ? null : picked);
  };

  const chooseApplication = (id) => {
    setApplication(id);
    const match = options.find((o) => o.id === id);
    if (match && !jobTitle.trim()) setJobTitle(`${match.role} at ${match.company}`);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (mode === 'upload' && !file) return setError('Choose a resume file to check.');
    if (mode === 'paste' && !text.trim()) return setError('Paste your resume text to check it.');
    if (jobDescription.length > JOB_DESCRIPTION_MAX) return setError('The job description is too long. Keep the main requirements.');

    setBusy(true);
    try {
      await onSubmit({ mode, file, text, jobTitle: jobTitle.trim(), jobDescription: jobDescription.trim(), application });
      setFile(null);
      setText('');
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const tabClass = (active) =>
    `flex-1 rounded px-g-md py-2 text-label-lg transition-colors duration-state ${active ? 'bg-brand-container/25 text-brand' : 'text-ink-variant hover:bg-surface-container hover:text-ink'}`;

  return (
    <form onSubmit={submit} noValidate className="card flex flex-col gap-g-md p-g-lg" aria-label="Check a resume">
      <h2 className="text-title-lg text-ink">{savedCheck ? 'Check against another job' : 'Check a resume'}</h2>

      {mode === 'saved' ? (
        <div className="flex items-start justify-between gap-g-md rounded border border-outline-variant/50 bg-surface-container p-g-md">
          <div className="min-w-0">
            <p className="text-label-lg text-ink">Using your saved resume</p>
            <p className="truncate text-body-sm text-ink-variant">{savedCheck.fileName || 'Pasted text'} · {formatDate(savedCheck.createdAt)}</p>
          </div>
          <button type="button" onClick={onLeaveSaved} className="shrink-0 rounded px-g-sm py-1 text-label-lg text-brand hover:bg-surface-high">
            Use a different resume
          </button>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="How to add your resume" className="flex gap-g-xs rounded bg-surface-lowest p-1">
            <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')} className={tabClass(tab === 'upload')}>Upload file</button>
            <button type="button" role="tab" aria-selected={tab === 'paste'} onClick={() => setTab('paste')} className={tabClass(tab === 'paste')}>Paste text</button>
          </div>

          {tab === 'upload' ? (
            <label
              htmlFor={fileId}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files?.[0]); }}
              className={`flex cursor-pointer flex-col items-center gap-g-xs rounded border border-dashed px-g-md py-g-lg text-center transition-colors duration-state focus-within:ring-2 focus-within:ring-brand ${
                dragging ? 'border-brand bg-brand-container/15' : 'border-outline hover:border-brand hover:bg-surface-container'
              }`}
            >
              <input id={fileId} type="file" accept=".pdf,.docx,.tex,.txt" className="sr-only" onChange={(e) => chooseFile(e.target.files?.[0])} />
              <span className="icon text-brand" aria-hidden="true">{file ? 'task' : 'upload_file'}</span>
              {file ? (
                <>
                  <span className="max-w-full truncate text-label-lg text-ink">{file.name}</span>
                  <span className="text-body-sm text-ink-variant">{megabytes(file.size)} MB · click to choose a different file</span>
                </>
              ) : (
                <>
                  <span className="text-label-lg text-ink">Drop your resume here, or click to browse</span>
                  <span className="text-body-sm text-ink-variant">PDF, DOCX, LaTeX (.tex) or TXT, up to 5 MB</span>
                </>
              )}
            </label>
          ) : (
            <Field as="textarea" label="Resume text" rows={9} maxLength={RESUME_TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the full text of your resume" hint="Copy the text from your document, or paste LaTeX source. Headings like Education and Skills should be on their own lines." />
          )}
        </>
      )}

      <fieldset className="flex flex-col gap-g-md border-t border-outline-variant/50 pt-g-md">
        <legend className="mb-g-sm text-label-lg text-ink">Target job <span className="text-body-sm text-outline">(optional)</span></legend>
        {options.length > 0 && (
          <Field as="select" label="Link to an application" value={application} onChange={(e) => chooseApplication(e.target.value)}>
            <option value="">None</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.company} · {o.role}</option>)}
          </Field>
        )}
        <Field label="Job title" placeholder="Backend developer intern" maxLength={120} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        <Field
          as="textarea"
          label="Job description"
          rows={6}
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="Paste the job posting, including the requirements"
          hint={`Adds a keyword match. ${jobDescription.length.toLocaleString()} / ${JOB_DESCRIPTION_MAX.toLocaleString()} characters.`}
        />
      </fieldset>

      {error && (
        <div role="alert" className="flex items-start gap-g-sm rounded border border-error/40 bg-error-container/30 p-g-md text-body-md text-error-on">
          <span className="icon" aria-hidden="true">error</span>
          {error}
        </div>
      )}

      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? 'Checking' : savedCheck ? 'Check again' : 'Check resume'}
      </button>
      <p className="text-body-sm text-outline">
        Your resume text is saved to your account so you can check it against other jobs. Delete a check to remove it.
      </p>
    </form>
  );
}
