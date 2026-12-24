import React, { useState } from 'react';
import { ArrowLeft, Loader2, Shield, User as UserIcon } from 'lucide-react';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);

  const isSignup = initialMode === 'signup';

  async function handleSubmit(e: React.FormEvent) {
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

  function fillDemo(demoEmail: string, demoPass: string) {
    onSwitchMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setFieldErrors({});
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-[400px]">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Live Match
        </button>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-6 sm:p-7">
          {/* Wordmark */}
          <div className="mb-6 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#10B981] text-sm font-black text-[#0B0F19]">
              K
            </span>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">Krikbuzz Live</span>
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
              </span>
            </div>
          </div>

          <h1 className="text-xl font-bold text-white">
            {isSignup ? 'Create your fan account' : 'Sign in to watch live'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Predict overs, join fan chat, and climb the live leaderboard.
          </p>

          {fieldErrors.form && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-300"
            >
              {fieldErrors.form}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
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
                placeholder="fan@krikbuzz.live"
                className="h-12 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
              />
              {fieldErrors.email && (
                <p role="alert" className="mt-1 text-xs text-[#EF4444]">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                Password
              </label>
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
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] text-sm font-bold text-[#0B0F19] transition hover:bg-emerald-400 disabled:opacity-70"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                'Enter Live Match'
              )}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-400">
            {isSignup ? 'Already have an account?' : 'New to Krikbuzz Live?'}{' '}
            <button
              type="button"
              onClick={() => {
                setFieldErrors({});
                onSwitchMode(isSignup ? 'login' : 'signup');
              }}
              className="font-semibold text-[#10B981] hover:underline"
            >
              {isSignup ? 'Sign In' : 'Create Account'}
            </button>
          </p>

          <div className="mt-5 border-t border-[#1E293B] pt-4">
            <p className="mb-2 text-[11px] font-medium text-slate-400">Quick demo logins:</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fillDemo('fan@krikbuzz.live', 'fan123')}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B0F19] py-2 text-xs text-slate-200 hover:border-[#10B981]/60"
              >
                <UserIcon className="h-3.5 w-3.5 text-[#10B981]" />
                Fan Demo
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@krikbuzz.live', 'admin123')}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B0F19] py-2 text-xs text-slate-200 hover:border-[#F59E0B]/60"
              >
                <Shield className="h-3.5 w-3.5 text-[#F59E0B]" />
                Admin Demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
