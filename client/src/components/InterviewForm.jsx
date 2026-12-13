import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { getApplicationOptions } from '../api/applications';
import { parseApiError } from '../api/axios';
import { INTERVIEW_MODES, INTERVIEW_OUTCOMES, INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../lib/constants';
import { defaultInterviewTime, toInputDateTime } from '../lib/format';
import { interviewSchema, toInterviewPayload } from '../lib/interviewSchema';
import Field from './Field';

const FORM_FIELDS = ['application', 'round', 'type', 'mode', 'scheduledAt', 'meetingLink', 'interviewer', 'status', 'outcome', 'prepNotes', 'questionsAsked'];

function defaultsFor(interview, defaultApplicationId) {
  if (!interview) {
    return {
      application: defaultApplicationId || '', round: '', type: 'Technical', mode: 'Online',
      scheduledAt: defaultInterviewTime(), meetingLink: '', interviewer: '', status: 'Scheduled',
      outcome: 'Pending', prepNotes: '', questionsAsked: '',
    };
  }
  return {
    application: interview.application?.id || '',
    round: interview.round,
    type: interview.type,
    mode: interview.mode,
    scheduledAt: toInputDateTime(interview.scheduledAt),
    meetingLink: interview.meetingLink || '',
    interviewer: interview.interviewer || '',
    status: interview.status,
    outcome: interview.outcome,
    prepNotes: interview.prepNotes || '',
    questionsAsked: interview.questionsAsked || '',
  };
}

function Inner({ interview, defaultApplicationId, options, onSubmit, onCancel, onDelete }) {
  const editing = Boolean(interview);
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(interviewSchema), defaultValues: defaultsFor(interview, defaultApplicationId) });

  const submit = async (values) => {
    setFormError('');
    try {
      await onSubmit(toInterviewPayload(values));
    } catch (err) {
      const { message, fields } = parseApiError(err);
      const mapped = fields.filter((f) => FORM_FIELDS.includes(f.field));
      mapped.forEach((f) => setError(f.field, { message: f.message }));
      if (mapped.length === 0) setFormError(message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-g-md overflow-y-auto px-g-lg py-g-lg">
        {formError && (
          <div role="alert" className="flex items-start gap-g-sm rounded border border-error/40 bg-error-container/30 p-g-md text-body-md text-error-on">
            <span className="icon" aria-hidden="true">error</span>
            {formError}
          </div>
        )}

        <Field as="select" label="Application" error={errors.application?.message} {...register('application')}>
          <option value="">Choose an application</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.company} · {o.role}</option>
          ))}
        </Field>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Round" placeholder="Technical round 1" autoFocus={!editing} error={errors.round?.message} {...register('round')} />
          <Field label="Date and time" type="datetime-local" error={errors.scheduledAt?.message} {...register('scheduledAt')} />
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field as="select" label="Type" error={errors.type?.message} {...register('type')}>
            {INTERVIEW_TYPES.map((t) => <option key={t}>{t}</option>)}
          </Field>
          <Field as="select" label="Mode" error={errors.mode?.message} {...register('mode')}>
            {INTERVIEW_MODES.map((m) => <option key={m}>{m}</option>)}
          </Field>
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Meeting link" type="url" placeholder="https://meet.google.com/…" error={errors.meetingLink?.message} {...register('meetingLink')} />
          <Field label="Interviewer" placeholder="Name or panel" error={errors.interviewer?.message} {...register('interviewer')} />
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field as="select" label="Status" error={errors.status?.message} {...register('status')}>
            {INTERVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Field>
          <Field as="select" label="Result" error={errors.outcome?.message} {...register('outcome')}>
            {INTERVIEW_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
          </Field>
        </div>

        <Field as="textarea" label="Prep notes" placeholder="Topics to revise, questions to ask them" error={errors.prepNotes?.message} {...register('prepNotes')} />
        <Field as="textarea" label="Questions asked" placeholder="What they asked, how it went" error={errors.questionsAsked?.message} {...register('questionsAsked')} />
      </div>

      <footer className="flex items-center gap-g-sm border-t border-outline-variant/50 bg-surface-low px-g-lg py-g-md">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="mr-auto flex items-center gap-g-xs rounded px-g-sm py-3 text-label-lg text-rejected transition-colors duration-state hover:bg-rejected-container/40"
          >
            <span className="icon" aria-hidden="true">delete</span>
            Delete
          </button>
        )}
        <button type="button" onClick={onCancel} className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container">
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Saving' : editing ? 'Save changes' : 'Schedule interview'}
        </button>
      </footer>
    </form>
  );
}

/** Loads the application choices first, so the dropdown can show the right value on open. */
export default function InterviewForm({ interview, ...props }) {
  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getApplicationOptions(controller.signal)
      .then((items) => {
        // Make sure the interview's own application is selectable even if the list was capped.
        const own = interview?.application;
        setOptions(own && !items.some((i) => i.id === own.id) ? [own, ...items] : items);
      })
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setLoadError(parseApiError(err).message);
      });
    return () => controller.abort();
  }, [interview]);

  if (loadError) {
    return (
      <div role="alert" className="p-g-lg text-body-md text-error">{loadError}</div>
    );
  }
  if (!options) {
    return (
      <div className="flex flex-col gap-g-md p-g-lg" role="status" aria-live="polite">
        <div className="h-10 animate-pulse rounded bg-surface-highest" />
        <div className="h-10 animate-pulse rounded bg-surface-highest" />
        <span className="sr-only">Loading</span>
      </div>
    );
  }
  if (options.length === 0) {
    return (
      <div className="flex flex-col items-start gap-g-md p-g-lg">
        <p className="text-body-md text-ink-variant">You need an application before you can schedule an interview.</p>
        <Link to="/applications?new=1" className="btn-primary">Add an application</Link>
      </div>
    );
  }
  return <Inner interview={interview} options={options} {...props} />;
}
