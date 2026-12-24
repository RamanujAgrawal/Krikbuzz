import React, { useState } from 'react';
import { CheckCircle2, Lock, Trophy } from 'lucide-react';
import type {
  LeaderboardEntry,
  MatchState,
  PredictionBucket,
  PredictionRecord,
  User,
} from '../types';

interface PredictTabProps {
  matchState: MatchState | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  user: User | null;
  token: string | null;
  onOpenAuth: () => void;
  onPredictionSubmitted: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string }> = [
  { value: '0-5', label: '0–5' },
  { value: '6-10', label: '6–10' },
  { value: '11+', label: '11+' },
];

export const PredictTab: React.FC<PredictTabProps> = ({
  matchState,
  myPredictions,
  leaderboard,
  user,
  token,
  onOpenAuth,
  onPredictionSubmitted,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const currentInnings = matchState?.match.currentInnings || 1;
  const nextOver = matchState?.nextOverToPredict || 1;
  const oversLimit = matchState?.match.oversLimit || 5;
  const isLocked = nextOver > oversLimit || matchState?.match.status === 'completed';

  const existingForNext = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === nextOver
  );

  async function handlePredict(bucket: PredictionBucket) {
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/matches/${matchState?.match.id || 'demo'}/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          innings: currentInnings,
          over: nextOver,
          bucket,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit prediction');
        return;
      }
      setSuccess(`Locked ${bucket} runs for Over ${nextOver}!`);
      onPredictionSubmitted();
    } catch {
      setError('Network error submitting prediction.');
    } finally {
      setSubmitting(false);
    }
  }

  const topTen = leaderboard.slice(0, 10);
  const myRankIdx = user ? leaderboard.findIndex((e) => e.userId === user.id) : -1;
  const myEntryOutsideTop10 = myRankIdx >= 10 ? leaderboard[myRankIdx] : null;

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white tabular-nums">
            Predict Over {nextOver} Runs
          </h2>
          {isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#EF4444]">
              <Lock className="h-3 w-3" /> LOCKED
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
              OPEN
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mt-3 rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-emerald-300">
            {success}
          </div>
        )}

        {existingForNext ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-sm text-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0" />
            <span>
              Locked in <strong className="tabular-nums">{existingForNext.bucket} runs</strong> for Inn{' '}
              {existingForNext.innings}, Over {existingForNext.over}.
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={submitting || isLocked}
                onClick={() => handlePredict(b.value)}
                className="flex h-14 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B0F19] text-sm font-bold text-white tabular-nums transition hover:border-[#10B981] hover:bg-[#10B981]/10 disabled:opacity-40"
              >
                {b.label}
              </button>
            ))}
          </div>
        )}

        <p className="mt-2.5 text-center text-[11px] text-slate-400">
          +10 exact · +3 adjacent
        </p>

        {!user && (
          <p className="mt-2 text-center text-xs text-slate-400">
            <button type="button" onClick={onOpenAuth} className="font-semibold text-[#10B981] hover:underline">
              Sign in
            </button>{' '}
            to lock your prediction.
          </p>
        )}
      </section>

      {/* Past Picks Strip */}
      {user && myPredictions.length > 0 && (
        <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Past Picks
          </h3>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {myPredictions.map((p) => (
              <div
                key={p.id}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3 py-2 text-xs tabular-nums"
              >
                <span className="text-slate-400">
                  I{p.innings}·O{p.over}
                </span>
                <strong className="text-white">{p.bucket}</strong>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      p.points === 10
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : p.points === 3
                          ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                          : 'bg-[#1E293B] text-slate-400'
                    }`}
                  >
                    +{p.points ?? 0}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Live</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Leaderboard Table */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#F59E0B]" />
          <h3 className="text-sm font-bold text-white">Leaderboard</h3>
        </div>

        {topTen.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-400">
            No predictions scored yet. Lock in the next over!
          </p>
        ) : (
          <div className="space-y-1.5">
            {topTen.map((entry, idx) => (
              <div
                key={entry.userId}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs tabular-nums ${
                  user?.id === entry.userId
                    ? 'border-[#10B981]/40 bg-[#10B981]/10'
                    : 'border-[#1E293B] bg-[#0B0F19]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      idx === 0
                        ? 'bg-[#F59E0B] text-[#0B0F19]'
                        : idx === 1
                          ? 'bg-slate-300 text-[#0B0F19]'
                          : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-[#1E293B] text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{entry.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {entry.exactHits} exact · {entry.predictionsCount} picks
                    </p>
                  </div>
                </div>
                <span className="font-bold text-[#10B981]">{entry.points} pts</span>
              </div>
            ))}

            {myEntryOutsideTop10 && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs tabular-nums">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1E293B] text-[11px] font-bold text-white">
                    {myRankIdx + 1}
                  </span>
                  <span className="font-semibold text-white">{myEntryOutsideTop10.name} (You)</span>
                </div>
                <span className="font-bold text-[#10B981]">{myEntryOutsideTop10.points} pts</span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
