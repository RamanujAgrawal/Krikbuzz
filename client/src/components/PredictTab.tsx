import React, { useState } from 'react';
import { Lock, Trophy, CheckCircle2 } from 'lucide-react';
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

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { value: '6-10', label: '6–10 runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ runs', hint: 'Big hitting' },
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
  const isLockedOut = nextOver > oversLimit || matchState?.match.status === 'completed';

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
      setSuccess(`Locked in ${bucket} runs for Innings ${currentInnings}, Over ${nextOver}!`);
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
      <section className="rounded-2xl border border-pitch-700 bg-pitch-900 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Predict Next Over</h2>
            <p className="text-xs text-slate-400">
              Innings {currentInnings} • Over {nextOver} • +10 pts exact, +3 pts adjacent
            </p>
          </div>
          {isLockedOut && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              <Lock className="h-3 w-3" /> Innings ending
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {success}
          </div>
        )}

        {existingForNext ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>
              You predicted <strong>{existingForNext.bucket} runs</strong> for Innings{' '}
              {existingForNext.innings}, Over {existingForNext.over}.
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={submitting || isLockedOut}
                onClick={() => handlePredict(b.value)}
                className="flex flex-col items-center rounded-xl border border-pitch-700 bg-pitch-950 p-3 text-center transition hover:border-emerald-500 hover:bg-emerald-500/10 disabled:opacity-40"
              >
                <span className="text-sm font-bold text-white">{b.label}</span>
                <span className="mt-0.5 text-[11px] text-slate-400">{b.hint}</span>
              </button>
            ))}
          </div>
        )}

        {!user && (
          <p className="mt-3 text-xs text-slate-400">
            <button type="button" onClick={onOpenAuth} className="text-emerald-400 underline">
              Sign in
            </button>{' '}
            to lock your over prediction and climb the leaderboard.
          </p>
        )}
      </section>

      {/* My Predictions */}
      {user && myPredictions.length > 0 && (
        <section className="rounded-2xl border border-pitch-700 bg-pitch-900 p-4">
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Your Predictions
          </h3>
          <div className="space-y-2">
            {myPredictions.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-pitch-950 px-3 py-2 text-xs"
              >
                <span className="text-slate-300">
                  Inn {p.innings} • Over {p.over} — <strong className="text-white">{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold ${
                      p.points === 10
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : p.points === 3
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    +{p.points ?? 0} pts
                  </span>
                ) : (
                  <span className="text-slate-500">Pending</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Leaderboard */}
      <section className="rounded-2xl border border-pitch-700 bg-pitch-900 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">Live Fan Leaderboard</h3>
        </div>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No predictions scored yet. Be the first to predict!
          </p>
        ) : (
          <div className="space-y-2">
            {leaderboard.map((entry, idx) => (
              <div
                key={entry.userId}
                className="flex items-center justify-between rounded-xl border border-pitch-800 bg-pitch-950 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full font-bold ${
                      idx === 0
                        ? 'bg-amber-500 text-pitch-950'
                        : idx === 1
                          ? 'bg-slate-300 text-pitch-950'
                          : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-pitch-800 text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-white">{entry.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {entry.predictionsCount} predictions • {entry.exactHits} exact
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-400">
                  {entry.points} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
