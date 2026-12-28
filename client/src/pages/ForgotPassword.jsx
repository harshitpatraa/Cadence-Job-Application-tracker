import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { parseApiError } from '../api/axios';
import { requestPasswordReset } from '../api/password';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { forgotPasswordSchema } from '../lib/schemas';

export default function ForgotPassword() {
  const [sentTo, setSentTo] = useState('');
  const [formError, setFormError] = useState('');
  const [resending, setResending] = useState(false);
  const [resendNote, setResendNote] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }) => {
    setFormError('');
    try {
      await requestPasswordReset(email);
      setSentTo(email);
    } catch (err) {
      setFormError(parseApiError(err).message);
    }
  };

  const resend = async () => {
    setResending(true);
    setResendNote('');
    try {
      await requestPasswordReset(sentTo);
      setResendNote('Sent again. Emails can take a minute to arrive.');
    } catch (err) {
      setResendNote(parseApiError(err).message);
    } finally {
      setResending(false);
    }
  };

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`If an account exists for ${sentTo}, we sent a link to reset the password.`}
        footer={<Link to="/login" className="text-brand hover:underline">Back to sign in</Link>}
      >
        <ul className="flex flex-col gap-g-sm text-body-md text-ink-variant">
          {[
            'The link works once and expires in 30 minutes.',
            'Not there yet? Check your spam or promotions folder.',
            'We only send one email a minute, so wait a moment before asking again.',
          ].map((line) => (
            <li key={line} className="flex items-start gap-g-sm">
              <span className="icon mt-0.5 text-[18px] text-brand" aria-hidden="true">check</span>
              {line}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-g-sm">
          <button type="button" onClick={resend} disabled={resending} className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container disabled:opacity-60">
            {resending ? 'Sending' : 'Send again'}
          </button>
          <button type="button" onClick={() => { setSentTo(''); setResendNote(''); }} className="rounded px-g-md py-3 text-label-lg text-brand hover:bg-surface-container">
            Use a different email
          </button>
        </div>
        {resendNote && <p role="status" className="text-body-sm text-ink-variant">{resendNote}</p>}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a link to choose a new one."
      footer={
        <>
          Remembered it?{' '}
          <Link to="/login" className="text-brand hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-g-md">
        {formError && (
          <div role="alert" className="flex items-start gap-g-sm rounded border border-error/40 bg-error-container/30 p-g-md text-body-md text-error-on">
            <span className="icon" aria-hidden="true">error</span>
            {formError}
          </div>
        )}
        <Field label="Email" type="email" autoComplete="email" autoFocus placeholder="you@college.edu" error={errors.email?.message} {...register('email')} />
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Sending' : 'Send reset link'}
        </button>
      </form>
    </AuthLayout>
  );
}
