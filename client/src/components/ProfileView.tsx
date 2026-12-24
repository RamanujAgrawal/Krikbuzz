import React from 'react';
import { LogOut, Shield, User as UserIcon } from 'lucide-react';
import type { LeaderboardEntry, PredictionRecord, User } from '../types';

interface ProfileViewProps {
  user: User | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  myPredictions,
  leaderboard,
  onOpenAuth,
  onLogout,
}) => {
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
