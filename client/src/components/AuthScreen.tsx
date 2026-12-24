import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import type { User } from '../types';

interface AuthScreenProps {
  initialMode: 'login' | 'signup';
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onBack: () => void;
  onAuthSuccess: (token: string, user: User) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode,
  onSwitchMode,
  onBack,
  onAuthSuccess,
}) => {
  const [view, setView] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [issuedCodeHint, setIssuedCodeHint] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    code?: string;
    newPassword?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);

  // Sync view when parent route switches between /login and /signup
  React.useEffect(() => {
    setView(initialMode);
    setForgotStep('request');
    setFieldErrors({});
  }, [initialMode]);

  const isSignup = view === 'signup';
  const isForgot = view === 'forgot';

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof fieldErrors = {};
    if (isSignup && !name.trim()) errs.name = 'Please enter your name.';
    if (!email.trim() || !email.includes('@')) errs.email = 'Enter a valid email address.';
    if (password.length < 4) errs.password = 'Password must be at least 4 characters.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSuccessMsg(null);
    setLoading(true);
    try {
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
      const body = isSignup ? { email, password, name } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = String(data.error || 'Authentication failed');
        if (msg.toLowerCase().includes('email')) {
          setFieldErrors({ email: msg });
        } else if (msg.toLowerCase().includes('password') || msg.toLowerCase().includes('credential')) {
          setFieldErrors({ password: msg });
        } else {
          setFieldErrors({ form: msg });
        }
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setFieldErrors({ form: 'Network error — please try again.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setFieldErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFieldErrors({ email: data.error || 'Could not find account.' });
        return;
      }
      setIssuedCodeHint(data.resetCode || null);
      setForgotStep('reset');
    } catch {
      setFieldErrors({ form: 'Network error — please try again.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof fieldErrors = {};
    if (!resetCode.trim()) errs.code = 'Enter the 6-digit reset code.';
    if (newPassword.length < 4) errs.newPassword = 'Password must be at least 4 characters.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFieldErrors({ form: data.error || 'Failed to reset password.' });
        return;
      }
      setSuccessMsg('Password reset! Sign in with your new password.');
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setIssuedCodeHint(null);
      setView('login');
      onSwitchMode('login');
    } catch {
      setFieldErrors({ form: 'Network error — please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101522] flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-[400px]">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#A3ACBD] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Live Match
        </button>

        <div className="rounded-[22px] border border-[#2B354B]/70 bg-[#171D2D] p-6 sm:p-7 shadow-2xl">
          {/* Wordmark */}
          <div className="mb-5 flex items-center gap-1.5">
            <span className="text-lg font-black tracking-tight text-[#F5F7FA]">KRIKBUZZ</span>
            <span className="rounded-md bg-[#B5F34D] px-1.5 py-0.5 text-[11px] font-black text-[#101522]">
              LIVE
            </span>
          </div>

          <h1 className="text-xl font-bold text-white">
            {isForgot
              ? 'Reset your password'
              : isSignup
                ? 'Create your fan account'
                : 'Sign in to watch live'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {isForgot
              ? 'Enter your account email to generate a password reset code.'
              : 'Predict overs, join fan chat, and climb the live leaderboard.'}
          </p>

          {successMsg && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-[#B5F34D]/40 bg-[#B5F34D]/10 px-3 py-2 text-xs text-[#B5F34D]"
            >
              {successMsg}
            </div>
          )}

          {fieldErrors.form && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-300"
            >
              {fieldErrors.form}
            </div>
          )}

          {isForgot ? (
            forgotStep === 'request' ? (
              <form onSubmit={handleForgotRequest} noValidate className="mt-5 space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
                  />
                  {fieldErrors.email && (
                    <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B5F34D] text-sm font-black text-[#101522] transition hover:brightness-110 disabled:opacity-70"
                >
                  {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Send Reset Code'}
                </button>

                <p className="text-center text-xs text-slate-400">
                  Remembered your password?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldErrors({});
                      setView('login');
                    }}
                    className="font-semibold text-[#54D4E8] hover:underline"
                  >
                    Back to Sign In
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} noValidate className="mt-5 space-y-4">
                {issuedCodeHint && (
                  <div className="rounded-xl border border-[#54D4E8]/40 bg-[#54D4E8]/10 px-3 py-2 text-xs text-[#54D4E8]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <KeyRound className="h-3.5 w-3.5" />
                      Your reset code: <strong className="font-mono">{issuedCodeHint}</strong>
                    </span>
                  </div>
                )}

                <div>
                  <label htmlFor="reset-code" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Reset Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="6-digit code"
                    className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
                  />
                  {fieldErrors.code && (
                    <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                      {fieldErrors.code}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="reset-new-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                    New Password
                  </label>
                  <input
                    id="reset-new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••"
                    className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
                  />
                  {fieldErrors.newPassword && (
                    <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                      {fieldErrors.newPassword}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B5F34D] text-sm font-black text-[#101522] transition hover:brightness-110 disabled:opacity-70"
                >
                  {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Reset Password'}
                </button>
              </form>
            )
          ) : (
            <>
              <form onSubmit={handleAuthSubmit} noValidate className="mt-5 space-y-4">
                {isSignup && (
                  <div>
                    <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-slate-300">
                      Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
                    />
                    {fieldErrors.name && (
                      <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
                  />
                  {fieldErrors.email && (
                    <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {!isSignup && (
                      <button
                        type="button"
                        onClick={() => {
                          setFieldErrors({});
                          setSuccessMsg(null);
                          setForgotStep('request');
                          setView('forgot');
                        }}
                        className="text-xs font-medium text-[#54D4E8] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
                  />
                  {fieldErrors.password && (
                    <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B5F34D] text-sm font-black text-[#101522] transition hover:brightness-110 disabled:opacity-70"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isSignup ? (
                    'Sign Up'
                  ) : (
                    'Login'
                  )}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-400">
                {isSignup ? 'Already have an account?' : 'New to Krikbuzz Live?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setFieldErrors({});
                    setSuccessMsg(null);
                    onSwitchMode(isSignup ? 'login' : 'signup');
                  }}
                  className="font-semibold text-[#B5F34D] hover:underline"
                >
                  {isSignup ? 'Sign In' : 'Create Account'}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
