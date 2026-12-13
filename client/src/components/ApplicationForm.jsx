import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { parseApiError } from '../api/axios';
import { applicationSchema, toPayload } from '../lib/applicationSchema';
import { JOB_TYPES, SOURCES, STATUSES, WORK_MODES } from '../lib/constants';
import { toInputDate, todayInput } from '../lib/format';
import Field from './Field';

const FORM_FIELDS = ['company', 'role', 'status', 'jobType', 'workMode', 'location', 'source', 'link', 'salary', 'appliedDate', 'followUpDate', 'notes'];

function defaultsFor(application, defaultStatus) {
  if (!application) {
    const status = defaultStatus || 'Applied';
    return {
      company: '', role: '', status, jobType: 'Internship', workMode: 'On-site',
      location: '', source: '', link: '', salary: '', appliedDate: status === 'Wishlist' ? '' : todayInput(), followUpDate: '', notes: '',
    };
  }
  return {
    company: application.company,
    role: application.role,
    status: application.status,
    jobType: application.jobType,
    workMode: application.workMode,
    location: application.location || '',
    source: application.source || '',
    link: application.link || '',
    salary: application.salary || '',
    appliedDate: toInputDate(application.appliedDate),
    followUpDate: toInputDate(application.followUpDate),
    notes: application.notes || '',
  };
}

export default function ApplicationForm({ application, defaultStatus, onSubmit, onCancel, onDelete }) {
  const editing = Boolean(application);
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(applicationSchema), defaultValues: defaultsFor(application, defaultStatus) });

  const submit = async (values) => {
    setFormError('');
    try {
      await onSubmit(toPayload(values));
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

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Company" placeholder="Google" autoFocus={!editing} error={errors.company?.message} {...register('company')} />
          <Field label="Role" placeholder="SDE intern" error={errors.role?.message} {...register('role')} />
        </div>

        <div className="grid gap-g-md sm:grid-cols-3">
          <Field as="select" label="Stage" error={errors.status?.message} {...register('status')}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Field>
          <Field as="select" label="Type" error={errors.jobType?.message} {...register('jobType')}>
            {JOB_TYPES.map((s) => <option key={s}>{s}</option>)}
          </Field>
          <Field as="select" label="Work mode" error={errors.workMode?.message} {...register('workMode')}>
            {WORK_MODES.map((s) => <option key={s}>{s}</option>)}
          </Field>
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Location" placeholder="Bengaluru" error={errors.location?.message} {...register('location')} />
          <Field label="Salary or stipend" placeholder="₹40,000 / month" error={errors.salary?.message} {...register('salary')} />
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Applied on" type="date" error={errors.appliedDate?.message} {...register('appliedDate')} />
          <Field label="Follow up on" type="date" error={errors.followUpDate?.message} {...register('followUpDate')} />
        </div>

        <div className="grid gap-g-md sm:grid-cols-2">
          <Field label="Source" list="application-sources" placeholder="LinkedIn" error={errors.source?.message} {...register('source')} />
          <Field label="Job link" type="url" placeholder="https://" error={errors.link?.message} {...register('link')} />
        </div>
        <datalist id="application-sources">
          {SOURCES.map((s) => <option key={s} value={s} />)}
        </datalist>

        <Field as="textarea" label="Notes" placeholder="Referral from…, topics to revise, recruiter name" error={errors.notes?.message} {...register('notes')} />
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
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container"
        >
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Saving' : editing ? 'Save changes' : 'Add application'}
        </button>
      </footer>
    </form>
  );
}
