import React, { useState } from 'react';
import { KeyRound, Loader2, LogOut, Shield, User as UserIcon } from 'lucide-react';
import type { LeaderboardEntry, PredictionRecord, User } from '../types';

interface ProfileViewProps {
  user: User | null;
  token: string | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  token,
  myPredictions,
  leaderboard,
  onOpenAuth,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-[22px] border border-[#2B354B]/70 bg-[#171D2D] p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#20283A] text-[#54D4E8]">
            <UserIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-[#F5F7FA]">Sign in to view your profile</h1>
          <p className="mt-1 text-xs text-[#A3ACBD]">
            Track your over prediction accuracy, leaderboard rank, and match activity.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 h-11 w-full rounded-full bg-[#B5F34D] text-xs font-black uppercase tracking-wider text-[#101522]"
          >
            Sign In / Sign Up
          </button>
        </div>
      </div>
    );
  }

  const scored = myPredictions.filter((p) => p.status === 'scored');
  const exact = scored.filter((p) => p.points === 10).length;
  const accuracy = scored.length > 0 ? Math.round((exact / scored.length) * 100) : 0;
  const totalPoints = scored.reduce((s, p) => s + (p.points || 0), 0);
  const rankIdx = leaderboard.findIndex((e) => e.userId === user.id);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword || !newPassword) {
      setPwError('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 4) {
      setPwError('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setChangingPw(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || 'Failed to change password.');
        return;
      }
      setPwSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setPwError('Network error changing password.');
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 space-y-5">
      <section className="rounded-[22px] border border-[#2B354B]/70 bg-[#171D2D] p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#54D4E8] text-xl font-black text-[#101522]">
              {user.name.charAt(0).toUpperCase()}
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#F5F7FA]">{user.name}</h1>
              <p className="text-xs text-[#A3ACBD]">{user.email}</p>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#20283A] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#54D4E8]">
                {user.role === 'admin' && <Shield className="h-3 w-3 text-[#F59E0B]" />}
                {user.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2B354B] bg-[#20283A] px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] hover:border-[#FF5B65]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[#2B354B] pt-4 text-center tabular-nums">
          <div>
            <p className="text-xl font-black text-[#F5F7FA]">{accuracy}%</p>
            <p className="text-[11px] text-[#A3ACBD]">Exact Acc.</p>
          </div>
          <div>
            <p className="text-xl font-black text-[#B5F34D]">{totalPoints}</p>
            <p className="text-[11px] text-[#A3ACBD]">Points</p>
          </div>
          <div>
            <p className="text-xl font-black text-[#54D4E8]">
              {rankIdx >= 0 ? `#${rankIdx + 1}` : '—'}
            </p>
            <p className="text-[11px] text-[#A3ACBD]">Rank</p>
          </div>
        </div>
      </section>

      {/* Change Password */}
      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-5">
        <div className="flex items-center gap-2 mb-3">
          <KeyRound className="h-4 w-4 text-[#54D4E8]" />
          <h2 className="text-sm font-bold text-[#F5F7FA]">Change Password</h2>
        </div>

        {pwError && (
          <div role="alert" className="mb-3 rounded-xl border border-[#FF5B65]/40 bg-[#FF5B65]/10 px-3 py-2 text-xs text-red-200">
            {pwError}
          </div>
        )}
        {pwSuccess && (
          <div role="status" className="mb-3 rounded-xl border border-[#B5F34D]/40 bg-[#B5F34D]/10 px-3 py-2 text-xs text-[#B5F34D]">
            {pwSuccess}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label htmlFor="profile-curr-pw" className="mb-1 block text-xs font-medium text-[#A3ACBD]">
              Current Password
            </label>
            <input
              id="profile-curr-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••"
              className="h-10 w-full rounded-xl border border-[#2B354B] bg-[#101522] px-3 text-xs text-[#F5F7FA] placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-new-pw" className="mb-1 block text-xs font-medium text-[#A3ACBD]">
                New Password
              </label>
              <input
                id="profile-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••"
                className="h-10 w-full rounded-xl border border-[#2B354B] bg-[#101522] px-3 text-xs text-[#F5F7FA] placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-confirm-pw" className="mb-1 block text-xs font-medium text-[#A3ACBD]">
                Confirm New Password
              </label>
              <input
                id="profile-confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••"
                className="h-10 w-full rounded-xl border border-[#2B354B] bg-[#101522] px-3 text-xs text-[#F5F7FA] placeholder-slate-500 focus:border-[#54D4E8] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={changingPw}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#B5F34D] px-5 text-xs font-black text-[#101522] transition hover:brightness-110 disabled:opacity-60"
          >
            {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update Password'}
          </button>
        </form>
      </section>

      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-5">
        <h2 className="mb-3 text-sm font-bold text-[#F5F7FA]">Recent Activity</h2>
        {myPredictions.length === 0 ? (
          <p className="text-xs text-[#A3ACBD]">No predictions made yet.</p>
        ) : (
          <div className="space-y-2">
            {myPredictions.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-[#20283A] px-3.5 py-2.5 text-xs tabular-nums"
              >
                <span className="text-[#F5F7FA]">
                  Predicted <strong>{p.bucket} runs</strong> · Inn {p.innings}, Over {p.over}
                </span>
                <span className="font-bold text-[#B5F34D]">
                  {p.status === 'scored' ? `+${p.points ?? 0} pts` : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
