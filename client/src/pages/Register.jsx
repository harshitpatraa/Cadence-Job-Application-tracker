import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { parseApiError } from '../api/axios';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { useAuth } from '../context/AuthContext';
import { registerSchema } from '../lib/schemas';

export default function Register() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { name: '', email: '', password: '' } });

  const onSubmit = async (values) => {
    setFormError('');
    try {
      await signUp(values);
      navigate('/', { replace: true });
    } catch (err) {
      const { message, fields } = parseApiError(err);
      // Show server-side field errors (e.g. email already taken) under the matching input.
      const mapped = fields.filter((f) => ['name', 'email', 'password'].includes(f.field));
      mapped.forEach((f) => setError(f.field, { message: f.message }));
      if (mapped.length === 0) setFormError(message);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start tracking applications in under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-brand hover:underline">
            Sign in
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
        <Field label="Full name" autoComplete="name" placeholder="Harshit" error={errors.name?.message} {...register('name')} />
        <Field label="Email" type="email" autoComplete="email" placeholder="you@college.edu" error={errors.email?.message} {...register('email')} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <button type="submit" className="btn-primary mt-g-xs" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}
