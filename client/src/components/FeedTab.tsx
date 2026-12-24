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
          <div key={i} className="h-20 animate-pulse rounded-2xl border border-[#1E293B] bg-[#131B2E]" />
        ))}
      </div>
    );
  }

  // Precompute end-of-over summaries keyed by `${innings}-${over}`
  const overSummaries = new Map<string, { runs: number; wickets: number }>();
  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const prev = overSummaries.get(key) || { runs: 0, wickets: 0 };
    prev.runs += b.totalRuns;
    if (b.isWicket) prev.wickets += 1;
    overSummaries.set(key, prev);
  }

  const teamShort = matchState?.match
    ? matchState.scoreboard.battingTeam === matchState.match.teamA
      ? matchState.match.teamAShort
      : matchState.match.teamBShort
    : '';

  return (
    <div className="space-y-4">
      {/* G2 Innings Break Highlight Cards */}
      {summaries.map((sum) => (
        <section
          key={sum.innings}
          className="rounded-2xl border border-[#F59E0B]/30 bg-[#131B2E] p-4"
          aria-label={`Innings ${sum.innings} AI summary`}
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
            <Sparkles className="h-4 w-4" />
            Innings {sum.innings} Break Recap
          </div>
          <p className="mt-1.5 text-sm font-medium text-white">{sum.summary}</p>
          <ul className="mt-2 space-y-1 text-xs text-slate-300 list-disc pl-4">
            {sum.highlights.map((h, idx) => (
              <li key={idx}>{h}</li>
            ))}
          </ul>
        </section>
      ))}

      {/* Ball-by-Ball Feed */}
      <section aria-label="Ball by ball commentary" aria-live="polite" className="space-y-2.5">
        {balls.length === 0 ? (
          <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-8 text-center text-sm text-slate-400">
            Waiting for the next delivery...
          </div>
        ) : (
          balls.map((ball) => {
            let badge = String(ball.totalRuns);
            let badgeClass = 'border-[#1E293B] bg-[#0B0F19] text-slate-200';
            if (ball.isWicket) {
              badge = 'W';
              badgeClass = 'border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]';
            } else if (ball.runsOffBat === 6) {
              badge = '6';
              badgeClass = 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#F59E0B]';
            } else if (ball.runsOffBat === 4) {
              badge = '4';
              badgeClass = 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#3B82F6]';
            } else if (ball.extraType === 'wide') {
              badge = 'Wd';
              badgeClass = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
            } else if (ball.extraType === 'noball') {
              badge = 'Nb';
              badgeClass = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
            }

            const isEndOfOver = ball.isLegal && ball.ballInOver === 6;
            const ovStats = overSummaries.get(`${ball.innings}-${ball.over}`);

            return (
              <React.Fragment key={ball.seq}>
                {isEndOfOver && ovStats && (
                  <div className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#1E293B]/60 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-300 tabular-nums">
                    <span>
                      END OF OVER {ball.over} · {ovStats.runs} Runs · {ovStats.wickets} Wkt
                    </span>
                    {matchState && (
                      <span className="text-[#10B981]">
                        {teamShort} {matchState.scoreboard.runs}/{matchState.scoreboard.wickets}
                      </span>
                    )}
                  </div>
                )}

                <article className="flex items-start gap-3 rounded-2xl border border-[#1E293B] bg-[#131B2E] p-3.5">
                  <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                    <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-black tabular-nums ${badgeClass}`}
                    >
                      {badge}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        <strong className="text-slate-200">{ball.bowler}</strong> to{' '}
                        <strong className="text-slate-200">{ball.batsman}</strong>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">#{ball.seq}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-100">{ball.commentary}</p>
                  </div>
                </article>
              </React.Fragment>
            );
          })
        )}
      </section>
    </div>
  );
};
