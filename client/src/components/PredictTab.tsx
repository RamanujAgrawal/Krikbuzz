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
  showLeaderboard?: boolean;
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
  showLeaderboard = true,
  onOpenAuth,
  onPredictionSubmitted,
}) => {
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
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

  async function handleSubmit() {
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
          bucket: selectedBucket,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit prediction');
        return;
      }
      setSuccess(`Locked ${selectedBucket} runs for Over ${nextOver}!`);
      onPredictionSubmitted();
    } catch {
      setError('Network error submitting prediction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 sm:p-5">
        <div className="scoreboard-gradient rounded-2xl p-4 text-[#101522]">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black">Predict next over!</h2>
            {isLocked ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF5B65] px-2.5 py-0.5 text-[11px] font-bold text-white">
                <Lock className="h-3 w-3" /> LOCKED
              </span>
            ) : (
              <span className="rounded-full bg-[#101522] px-2.5 py-0.5 text-[11px] font-bold text-[#B5F34D]">
                OPEN
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs font-semibold text-[#101522]/80 tabular-nums">
            {matchState?.scoreboard.battingTeam || 'India'} · Innings {currentInnings} · Over {nextOver}
          </p>
        </div>

        <h3 className="mt-4 text-center text-base font-bold text-[#F5F7FA]">How many runs?</h3>
        <p className="mt-0.5 text-center text-[11px] text-[#A3ACBD]">
          +10 pts exact · +3 pts adjacent
        </p>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-[#FF5B65]/40 bg-[#FF5B65]/10 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mt-3 rounded-xl border border-[#B5F34D]/40 bg-[#B5F34D]/10 px-3 py-2 text-xs text-[#B5F34D]">
            {success}
          </div>
        )}

        {existingForNext ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#B5F34D]/40 bg-[#20283A] p-3.5 text-sm text-[#F5F7FA]">
            <CheckCircle2 className="h-5 w-5 text-[#B5F34D] shrink-0" />
            <span>
              Locked <strong className="text-[#B5F34D] tabular-nums">{existingForNext.bucket} runs</strong> for Inn{' '}
              {existingForNext.innings}, Over {existingForNext.over}.
            </span>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setSelectedBucket(b.value)}
                    className={`flex h-16 flex-col items-center justify-center rounded-2xl border text-center transition tabular-nums disabled:opacity-40 ${
                      active
                        ? 'border-[#54D4E8] bg-[#54D4E8]/15 text-[#F5F7FA]'
                        : 'border-[#2B354B] bg-[#20283A] text-[#A3ACBD] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <span className="text-base font-black">{b.label}</span>
                    <span className="text-[11px]">Runs</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={submitting || isLocked}
              onClick={handleSubmit}
              className="mt-4 h-12 w-full rounded-full bg-[#B5F34D] text-xs font-black uppercase tracking-wider text-[#101522] transition hover:brightness-110 disabled:opacity-40"
            >
              {submitting ? 'Submitting...' : user ? 'Submit Prediction' : 'Sign In to Predict'}
            </button>
          </>
        )}

        <p className="mt-2.5 text-center text-[11px] text-[#A3ACBD]">
          One prediction per user per over.
        </p>
      </section>

      {/* Past Picks */}
      {user && myPredictions.length > 0 && (
        <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4">
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#A3ACBD]">
            Your History
          </h3>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {myPredictions.map((p) => (
              <div
                key={p.id}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-[#2B354B] bg-[#20283A] px-3 py-2 text-xs tabular-nums"
              >
                <span className="text-[#A3ACBD]">I{p.innings}·O{p.over}</span>
                <strong className="text-[#F5F7FA]">{p.bucket}</strong>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      p.points === 10
                        ? 'bg-[#B5F34D]/20 text-[#B5F34D]'
                        : p.points === 3
                          ? 'bg-[#54D4E8]/20 text-[#54D4E8]'
                          : 'bg-[#101522] text-[#A3ACBD]'
                    }`}
                  >
                    +{p.points ?? 0} pts
                  </span>
                ) : (
                  <span className="text-[11px] text-[#A3ACBD]">Live</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Match Leaderboard Preview */}
      {showLeaderboard && (
        <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4">
          <div className="mb-3 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#B5F34D]" />
            <h3 className="text-sm font-bold text-[#F5F7FA]">Match Leaderboard</h3>
          </div>
          {leaderboard.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#A3ACBD]">
              No predictions scored yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {leaderboard.slice(0, 5).map((entry, idx) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between rounded-xl bg-[#20283A] px-3 py-2 text-xs tabular-nums"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-[#54D4E8]">#{idx + 1}</span>
                    <span className="font-semibold text-[#F5F7FA]">{entry.name}</span>
                  </div>
                  <span className="font-bold text-[#B5F34D]">{entry.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
