import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parseApiError } from '../api/axios';
import { checkResetToken, resetPassword } from '../api/password';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { useAuth } from '../context/AuthContext';
import { resetPasswordSchema } from '../lib/schemas';

export default function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  // The token is in the URL fragment (#token=...), which browsers never send to a server.
  const [token] = useState(() => new URLSearchParams(location.hash.replace(/^#/, '')).get('token') || '');
  const [status, setStatus] = useState(token ? 'checking' : 'invalid'); // checking | valid | invalid
  const [formError, setFormError] = useState('');

  // Remove the token from the address bar and history once it has been read.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    checkResetToken(token)
      .then((valid) => active && setStatus(valid ? 'valid' : 'invalid'))
      .catch(() => active && setStatus('valid')); // a network hiccup: let them try, the server decides on submit
    return () => {
      active = false;
    };
  }, [token]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = async ({ password }) => {
    setFormError('');
    try {
      await resetPassword(token, password);
      await logout(); // clear any session this browser still had
      navigate('/login', { replace: true, state: { notice: 'Your password was updated. Sign in with the new one.' } });
    } catch (err) {
      const { message, code, fields } = parseApiError(err);
      if (code === 'INVALID_RESET_TOKEN') return setStatus('invalid');
      const mapped = fields.filter((f) => f.field === 'password');
      mapped.forEach((f) => setError('password', { message: f.message }));
      if (mapped.length === 0) setFormError(message);
    }
  };

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface" role="status" aria-live="polite">
        <span className="icon animate-spin text-brand" aria-hidden="true">progress_activity</span>
        <span className="sr-only">Checking your reset link</span>
      </div>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthLayout
        title="This link has expired"
        subtitle="Reset links work once and expire after 30 minutes. It may also have been replaced by a newer one."
        footer={<Link to="/login" className="text-brand hover:underline">Back to sign in</Link>}
      >
        <Link to="/forgot-password" className="btn-primary">
          Get a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="You will be signed out everywhere, then you can sign in with the new password."
      footer={<Link to="/login" className="text-brand hover:underline">Back to sign in</Link>}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-g-md">
        {formError && (
          <div role="alert" className="flex items-start gap-g-sm rounded border border-error/40 bg-error-container/30 p-g-md text-body-md text-error-on">
            <span className="icon" aria-hidden="true">error</span>
            {formError}
          </div>
        )}
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          autoFocus
          hint="At least 8 characters, with a letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <Field label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
        <button type="submit" className="btn-primary mt-g-xs" disabled={isSubmitting}>
          {isSubmitting ? 'Saving' : 'Update password'}
        </button>
      </form>
    </AuthLayout>
  );
}
