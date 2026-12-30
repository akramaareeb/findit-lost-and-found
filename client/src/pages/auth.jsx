import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { FieldError, Spinner } from '../components/common/ui';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/[0-9]/, 'Add a number');
const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
const registerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  phone: z.string().regex(/^[+0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional().or(z.literal('')),
  password,
});
function safeDestination(location) {
  const from = location.state?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : '/dashboard';
}
function AuthShell({ title, description, children }) {
  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-2 text-stone-600">{description}</p>
        {children}
      </div>
    </div>
  );
}
export function LoginPage() {
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });
  async function onSubmit(values) {
    setError('');
    try {
      await login(values);
      navigate(safeDestination(location), { replace: true });
    } catch (err) {
      setError(apiError(err));
    }
  }
  if (loading) return <Spinner />;
  if (user) return <Navigate to={safeDestination(location)} replace />;
  return (
    <AuthShell title="Welcome back" description="Login to manage reports, claims and messages.">
      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" autoComplete="email" {...register('email')} />
          <FieldError error={errors.email} />
        </div>
        <div>
          <label className="label">Password</label>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            {...register('password')}
          />
          <FieldError error={errors.password} />
        </div>
        <button className="btn-primary w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Logging in...' : 'Login'}
        </button>
      </form>
      <p className="mt-5 text-sm">
        <Link className="font-semibold text-brand-700" to="/forgot-password">
          Forgot password?
        </Link>
      </p>
      <p className="mt-2 text-sm text-stone-600">
        New to FindIt?{' '}
        <Link className="font-semibold text-brand-700" to="/register">
          Create account
        </Link>
      </p>
    </AuthShell>
  );
}
export function RegisterPage() {
  const { register: createAccount, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerSchema) });
  async function onSubmit(values) {
    setError('');
    try {
      await api.post('/auth/register/start', { ...values, phone: values.phone || undefined });
      setOtpSentTo(values.email);
    } catch (err) {
      setError(apiError(err));
    }
  }
  async function verifyOtp(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await createAccount({ email: otpSentTo, otp });
      navigate(safeDestination(location), { replace: true });
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Spinner />;
  if (user) return <Navigate to={safeDestination(location)} replace />;
  if (otpSentTo) {
    return (
      <AuthShell
        title="Check your email"
        description={`We sent a 6-digit code to ${otpSentTo}. Enter it to create your account.`}
      >
        <form className="mt-6 space-y-4" onSubmit={verifyOtp}>
          {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div>
            <label className="label">Verification code</label>
            <input
              className="input text-center text-2xl tracking-[0.4em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <button className="btn-primary w-full" disabled={busy || otp.length !== 6}>
            {busy ? 'Verifying...' : 'Verify and create account'}
          </button>
        </form>
        <p className="mt-5 text-sm text-stone-600">
          Didn't get the code? Check your spam folder, or{' '}
          <button
            type="button"
            className="font-semibold text-brand-700"
            onClick={() => setOtpSentTo('')}
          >
            go back and send it again
          </button>
          .
        </p>
      </AuthShell>
    );
  }
  return (
    <AuthShell
      title="Create your account"
      description="Report items, receive matches and communicate safely. We will email you a verification code first."
    >
      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div>
          <label className="label">Full name</label>
          <input className="input" autoComplete="name" {...register('name')} />
          <FieldError error={errors.name} />
        </div>
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" autoComplete="email" {...register('email')} />
          <FieldError error={errors.email} />
        </div>
        <div>
          <label className="label">Phone (optional)</label>
          <input className="input" autoComplete="tel" {...register('phone')} />
          <FieldError error={errors.phone} />
        </div>
        <div>
          <label className="label">Password</label>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            {...register('password')}
          />
          <FieldError error={errors.password} />
        </div>
        <button className="btn-primary w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Sending code...' : 'Send verification code'}
        </button>
      </form>
      <p className="mt-5 text-sm text-stone-600">
        Already registered?{' '}
        <Link className="font-semibold text-brand-700" to="/login">
          Login
        </Link>
      </p>
    </AuthShell>
  );
}
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setMessage(data.message);
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Forgot password"
      description="Enter your email and we will send a secure reset link if an account exists."
    >
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {message && <p className="rounded-2xl bg-brand-50 p-3 text-sm text-brand-800">{message}</p>}
        <div>
          <label className="label">Email</label>
          <input
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Sending...' : 'Send reset link'}
        </button>
      </form>
    </AuthShell>
  );
}
export function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [confirmValue, setConfirmValue] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (value !== confirmValue) {
      setMessage('Passwords do not match.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await api.post(`/auth/reset-password/${token}`, { password: value });
      navigate('/login');
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Reset password"
      description="Choose a strong new password. This link can be used only once."
    >
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {message && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{message}</p>}
        <div>
          <label className="label">New password</label>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <p className="mt-1 text-xs text-stone-500">
            At least 8 characters with lowercase, uppercase and a number.
          </p>
        </div>
        <div>
          <label className="label">Confirm new password</label>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={confirmValue}
            onChange={(e) => setConfirmValue(e.target.value)}
          />
        </div>
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Resetting...' : 'Reset password'}
        </button>
      </form>
    </AuthShell>
  );
}
const verificationAttempts = new Set();
export function VerifyEmailPage() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, message: '' });
  const started = useRef(false);
  useEffect(() => {
    if (started.current || verificationAttempts.has(token)) return;
    started.current = true;
    verificationAttempts.add(token);
    api
      .get(`/auth/verify-email/${token}`)
      .then(({ data }) => setState({ loading: false, message: data.message }))
      .catch((err) => setState({ loading: false, message: apiError(err) }));
  }, [token]);
  if (state.loading) return <Spinner label="Verifying email..." />;
  return (
    <AuthShell title="Email verification" description={state.message}>
      <Link className="btn-primary mt-6" to="/dashboard">
        Go to dashboard
      </Link>
    </AuthShell>
  );
}
