import React from 'react';
import { Crown, Trophy } from 'lucide-react';
import type { LeaderboardEntry, User } from '../types';

interface LeaderboardViewProps {
  leaderboard: LeaderboardEntry[];
  user: User | null;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({ leaderboard, user }) => {
  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3, 10);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#B5F34D]" />
          <h1 className="text-xl font-bold text-[#F5F7FA]">Leaderboard</h1>
        </div>
        <span className="rounded-full bg-[#20283A] px-3 py-1 text-xs font-semibold text-[#54D4E8]">
          Demo Match
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-10 text-center text-sm text-[#A3ACBD]">
          No predictions scored yet. Head to the Predict tab during a live match!
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 gap-3">
            {[1, 0, 2].map((posIdx) => {
              const entry = top3[posIdx];
              if (!entry) return <div key={posIdx} />;
              const isFirst = posIdx === 0;
              return (
                <div
                  key={entry.userId}
                  className={`flex flex-col items-center rounded-[20px] border p-4 text-center tabular-nums ${
                    isFirst
                      ? 'border-[#B5F34D]/50 bg-[#20283A] -translate-y-1 shadow-lg'
                      : 'border-[#2B354B]/70 bg-[#171D2D]'
                  }`}
                >
                  {isFirst && <Crown className="mb-1 h-5 w-5 text-[#F59E0B]" />}
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#101522] text-sm font-black text-[#54D4E8]">
                    {entry.name.charAt(0).toUpperCase()}
                  </span>
                  <p className="mt-2 w-full truncate text-xs font-bold text-[#F5F7FA]">
                    {entry.name}
                  </p>
                  <p className="mt-0.5 text-lg font-black text-[#B5F34D]">{entry.points}</p>
                  <span className="text-[11px] text-[#A3ACBD]">
                    {posIdx === 0 ? '1st' : posIdx === 1 ? '2nd' : '3rd'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Remaining Ranked List */}
          {rest.length > 0 && (
            <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-3 space-y-2">
              {rest.map((entry, idx) => (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs tabular-nums ${
                    user?.id === entry.userId ? 'bg-[#B5F34D]/10 border border-[#B5F34D]/30' : 'bg-[#20283A]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#A3ACBD] w-5">{idx + 4}</span>
                    <span className="font-semibold text-[#F5F7FA]">{entry.name}</span>
                  </div>
                  <span className="font-bold text-[#B5F34D]">{entry.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
