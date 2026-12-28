import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parseApiError } from '../api/axios';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { useAuth } from '../context/AuthContext';
import { loginSchema } from '../lib/schemas';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    setFormError('');
    try {
      await login(values);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setFormError(parseApiError(err).message);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to pick up where your pipeline left off."
      footer={
        <>
          New to Cadence?{' '}
          <Link to="/register" className="text-brand hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-g-md">
        {location.state?.notice && !formError && (
          <div role="status" className="flex items-start gap-g-sm rounded border border-success/40 bg-success-container/30 p-g-md text-body-md text-success-on">
            <span className="icon icon-fill" aria-hidden="true">check_circle</span>
            {location.state.notice}
          </div>
        )}
        {formError && (
          <div role="alert" className="flex items-start gap-g-sm rounded border border-error/40 bg-error-container/30 p-g-md text-body-md text-error-on">
            <span className="icon" aria-hidden="true">error</span>
            {formError}
          </div>
        )}
        <Field label="Email" type="email" autoComplete="email" placeholder="you@college.edu" error={errors.email?.message} {...register('email')} />
        <Field label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <div className="-mt-g-sm text-right">
          <Link to="/forgot-password" className="text-body-sm text-brand hover:underline">
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn-primary mt-g-xs" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
