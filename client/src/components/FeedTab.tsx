import React from 'react';
import { Sparkles } from 'lucide-react';
import type { BallEvent, InningsSummary, MatchState } from '../types';

interface FeedTabProps {
  balls: BallEvent[];
  matchState: MatchState | null;
  summaries: InningsSummary[];
  loading: boolean;
}

export const FeedTab: React.FC<FeedTabProps> = ({ balls, matchState, summaries, loading }) => {
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl bg-pitch-900 border border-pitch-800" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* G2 Innings Summaries */}
      {summaries.map((sum) => (
        <section
          key={sum.innings}
          className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
          aria-label={`Innings ${sum.innings} AI summary`}
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-4 w-4" />
            Innings {sum.innings} Summary
          </div>
          <p className="mt-1.5 text-sm text-slate-100">{sum.summary}</p>
          <ul className="mt-2 space-y-1 text-xs text-slate-300 list-disc pl-4">
            {sum.highlights.map((h, idx) => (
              <li key={idx}>{h}</li>
            ))}
          </ul>
        </section>
      ))}

      {/* Mini Batting & Bowling Scorecard */}
      {matchState && (matchState.batters.length > 0 || matchState.bowlers.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Batters ({matchState.scoreboard.battingTeam})
            </h3>
            <div className="space-y-1.5 text-xs">
              {matchState.batters.slice(-4).map((b) => (
                <div key={b.name} className="flex items-center justify-between">
                  <span className={b.isOut ? 'text-slate-400 line-through' : 'font-medium text-white'}>
                    {b.name}
                  </span>
                  <span className="font-mono text-slate-300">
                    <strong className="text-white">{b.runs}</strong>({b.balls}) • SR {b.strikeRate}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Bowlers ({matchState.scoreboard.bowlingTeam})
            </h3>
            <div className="space-y-1.5 text-xs">
              {matchState.bowlers.slice(-4).map((bw) => (
                <div key={bw.name} className="flex items-center justify-between">
                  <span className="font-medium text-white">{bw.name}</span>
                  <span className="font-mono text-slate-300">
                    {bw.overs}-{bw.runsConceded}-<strong className="text-emerald-400">{bw.wickets}</strong> (Econ {bw.economy})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Ball-by-Ball Feed */}
      <section aria-label="Ball by ball commentary" aria-live="polite" className="space-y-2.5">
        {balls.length === 0 ? (
          <div className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-8 text-center text-sm text-slate-400">
            Waiting for the next delivery...
          </div>
        ) : (
          balls.map((ball) => {
            let badge = String(ball.totalRuns);
            let badgeClass = 'bg-pitch-800 text-slate-200 border-pitch-700';
            if (ball.isWicket) {
              badge = 'W';
              badgeClass = 'bg-rose-500/20 text-rose-300 border-rose-500/50';
            } else if (ball.runsOffBat === 6) {
              badge = '6';
              badgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50';
            } else if (ball.runsOffBat === 4) {
              badge = '4';
              badgeClass = 'bg-amber-500/20 text-amber-300 border-amber-500/50';
            } else if (ball.extraType === 'wide') {
              badge = 'WD';
              badgeClass = 'bg-sky-500/20 text-sky-300 border-sky-500/40';
            } else if (ball.extraType === 'noball') {
              badge = 'NB';
              badgeClass = 'bg-sky-500/20 text-sky-300 border-sky-500/40';
            }

            return (
              <article
                key={ball.seq}
                className="flex items-start gap-3 rounded-2xl border border-pitch-700/70 bg-pitch-900 p-3.5 transition hover:border-pitch-600"
              >
                <div className="flex flex-col items-center gap-1 pt-0.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-black ${badgeClass}`}
                  >
                    {badge}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {ball.over - 1}.{ball.ballInOver}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      <strong className="text-slate-200">{ball.bowler}</strong> to{' '}
                      <strong className="text-slate-200">{ball.batsman}</strong>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">#{ball.seq}</span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-100">{ball.commentary}</p>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
