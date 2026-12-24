import React, { useState } from 'react';
import type { BallEvent, MatchState } from '../types';

interface FeedTabProps {
  balls: BallEvent[];
  matchState: MatchState | null;
  loading: boolean;
}

type Filter = 'all' | 'overs' | 'wickets' | 'fours';

export const FeedTab: React.FC<FeedTabProps> = ({ balls, matchState, loading }) => {
  const [filter, setFilter] = useState<Filter>('all');

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-[18px] bg-[#171D2D]" />
        ))}
      </div>
    );
  }

  const overSummaries = new Map<
    string,
    { runs: number; wickets: number; cumRuns: number; cumWickets: number }
  >();
  // Balls are newest-first; anchor from authoritative scoreboard.runs/wickets for current innings
  // and subtract backwards so End-of-Over totals are exact even if earlier overs weren't in /commentary.
  const currentInn = matchState?.scoreboard.innings ?? balls[0]?.innings ?? 1;
  let backRuns = matchState?.scoreboard.runs ?? 0;
  let backWickets = matchState?.scoreboard.wickets ?? 0;

  // Group runs & wickets per over
  const overOrder: string[] = [];
  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    if (!overSummaries.has(key)) {
      overSummaries.set(key, { runs: 0, wickets: 0, cumRuns: 0, cumWickets: 0 });
      overOrder.push(key);
    }
    const st = overSummaries.get(key)!;
    st.runs += b.totalRuns;
    if (b.isWicket) st.wickets += 1;
  }

  for (const key of overOrder) {
    const inn = parseInt(key.split('-')[0], 10);
    const st = overSummaries.get(key)!;
    if (inn === currentInn) {
      st.cumRuns = Math.max(0, backRuns);
      st.cumWickets = Math.max(0, backWickets);
      backRuns -= st.runs;
      backWickets -= st.wickets;
    } else {
      st.cumRuns = st.runs;
      st.cumWickets = st.wickets;
    }
  }

  const filteredBalls = balls.filter((b) => {
    if (filter === 'wickets') return b.isWicket;
    if (filter === 'fours') return b.runsOffBat === 4 || b.runsOffBat === 6;
    if (filter === 'overs') return b.isLegal && b.ballInOver === 6;
    return true;
  });

  const teamShort = matchState?.match
    ? matchState.scoreboard.battingTeam === matchState.match.teamA
      ? matchState.match.teamAShort
      : matchState.match.teamBShort
    : '';

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'overs', label: 'Overs' },
    { id: 'wickets', label: 'Wickets' },
    { id: 'fours', label: 'Fours & Sixes' },
  ];

  return (
    <div className="space-y-3">
      {/* Filter Pill Bar */}
      <div className="flex flex-wrap gap-1.5">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === f.id
                ? 'bg-[#B5F34D] text-[#101522]'
                : 'border border-[#2B354B] bg-[#171D2D] text-[#A3ACBD] hover:text-[#F5F7FA]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Ball-by-Ball Feed */}
      <section aria-label="Ball by ball commentary" aria-live="polite" className="space-y-2.5">
        {filteredBalls.length === 0 ? (
          <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-8 text-center text-sm text-[#A3ACBD]">
            {balls.length === 0 ? 'Waiting for the next delivery...' : 'No deliveries match this filter yet.'}
          </div>
        ) : (
          filteredBalls.map((ball) => {
            let badge = String(ball.totalRuns);
            let badgeClass = 'bg-[#20283A] text-[#F5F7FA] border-[#2B354B]';
            if (ball.isWicket) {
              badge = 'W';
              badgeClass = 'bg-[#FF5B65] text-white border-[#FF5B65]';
            } else if (ball.runsOffBat === 6) {
              badge = '6';
              badgeClass = 'bg-[#B5F34D] text-[#101522] border-[#B5F34D]';
            } else if (ball.runsOffBat === 4) {
              badge = '4';
              badgeClass = 'bg-[#54D4E8] text-[#101522] border-[#54D4E8]';
            } else if (ball.extraType === 'wide') {
              badge = ball.extras > 1 ? `${ball.extras}WD` : 'WD';
              badgeClass = 'bg-sky-500/20 text-sky-300 border-sky-500/40';
            } else if (ball.extraType === 'noball') {
              badge = 'NB';
              badgeClass = 'bg-sky-500/20 text-sky-300 border-sky-500/40';
            }

            const isEndOfOver = ball.isLegal && ball.ballInOver === 6;
            const ovStats = overSummaries.get(`${ball.innings}-${ball.over}`);

            return (
              <React.Fragment key={ball.seq}>
                {isEndOfOver && ovStats && (
                  <div className="flex items-center justify-between rounded-2xl border border-[#2B354B] bg-[#20283A] px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-[#A3ACBD] tabular-nums">
                    <span>
                      End of Over {ball.over} · {ovStats.runs} Runs · {ovStats.wickets} Wkt
                    </span>
                    {matchState && (
                      <span className="text-[#54D4E8]">
                        {teamShort} {ovStats.cumRuns}/{ovStats.cumWickets}
                      </span>
                    )}
                  </div>
                )}

                <article className="flex items-start gap-3 rounded-[18px] border border-[#2B354B]/70 bg-[#171D2D] p-3.5 transition hover:border-[#54D4E8]/40">
                  <div className="flex items-center gap-2.5 pt-0.5 shrink-0">
                    <span className="font-mono text-xs font-semibold text-[#A3ACBD] tabular-nums w-8">
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-black tabular-nums ${badgeClass}`}
                    >
                      {badge}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#A3ACBD]">
                      <span>
                        <strong className="text-[#F5F7FA]">{ball.bowler}</strong> to{' '}
                        <strong className="text-[#F5F7FA]">{ball.batsman}</strong>
                      </span>
                      <span className="font-mono text-[10px] text-[#A3ACBD]/70 tabular-nums">
                        #{ball.seq}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#F5F7FA]">{ball.commentary}</p>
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
