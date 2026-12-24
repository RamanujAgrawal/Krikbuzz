import React from 'react';
import type { BallEvent, MatchState } from '../types';

interface ScoreboardHeroProps {
  matchState: MatchState | null;
  balls: BallEvent[];
}

export const ScoreboardHero: React.FC<ScoreboardHeroProps> = ({ matchState, balls }) => {
  if (!matchState) {
    return (
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 h-44 animate-pulse rounded-[20px] bg-[#171D2D]" />
        <div className="hidden lg:block lg:col-span-5 h-44 animate-pulse rounded-[20px] bg-[#171D2D]" />
      </div>
    );
  }

  const { match, scoreboard, inningsList } = matchState;
  const inn1 = inningsList.find((i) => i.innings === 1);
  const inn2 = inningsList.find((i) => i.innings === 2);

  const cycleBalls = balls.filter(
    (b) => !match.cycle || !b.cycle || b.cycle === match.cycle
  );
  const innBalls = cycleBalls.filter((b) => b.innings === scoreboard.innings);
  const latestBall = innBalls[0];
  const displayOver = latestBall
    ? latestBall.over
    : Math.floor(scoreboard.legalBalls / 6) + 1;
  const currentOverBalls: BallEvent[] = [];
  for (const b of innBalls) {
    if (b.over === displayOver) {
      currentOverBalls.push(b);
    } else {
      break;
    }
  }
  currentOverBalls.reverse();

  // Compute real runs per over for the current innings from stored balls
  const overMap = new Map<number, number>();
  let minSyncedOver = Infinity;
  for (const b of cycleBalls) {
    if (b.innings === match.currentInnings) {
      overMap.set(b.over, (overMap.get(b.over) || 0) + b.totalRuns);
      if (b.over < minSyncedOver) minSyncedOver = b.over;
    }
  }
  const currentOverNum = Math.floor(scoreboard.legalBalls / 6) + 1;
  const totalOversToShow = Math.max(currentOverNum, Math.min(match.oversLimit, 6));
  const overBars = Array.from({ length: totalOversToShow }, (_, i) => {
    const overNum = i + 1;
    const hasBalls = overMap.has(overNum);
    const missingEarlier = !hasBalls && overNum < minSyncedOver && scoreboard.runs > 0;
    return {
      over: overNum,
      runs: overMap.get(overNum) || 0,
      missingEarlier,
    };
  });
  const maxOverRuns = Math.max(12, ...overBars.map((o) => o.runs));

  return (
    <div className="grid gap-4 md:grid-cols-12">
      {/* Cyan Gradient Scoreboard */}
      <section
        aria-label="Live match scoreboard"
        className="md:col-span-7 scoreboard-gradient rounded-[20px] p-4 sm:p-5 text-[#101522] shadow-xl min-w-0"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5B65] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              {match.status === 'live' ? 'LIVE' : match.status.toUpperCase()}
            </span>
            <span className="rounded-full bg-[#101522] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B5F34D]">
              {match.source === 'apish' ? 'REAL MATCH' : 'DEMO MATCH'}
            </span>
          </div>
          <span className="text-xs font-bold text-[#101522]/80">
            {scoreboard.innings === 1 ? '1st Innings' : '2nd Innings'} · {match.format}
          </span>
        </div>

        {/* Team Scores Row */}
        <div className="mt-4 grid grid-cols-11 items-center gap-2">
          <div className="col-span-5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#101522] text-xs font-black text-[#54D4E8]">
                {match.teamAShort}
              </span>
              <span className="text-sm font-extrabold">{match.teamAShort}</span>
            </div>
            <div className="mt-1 tabular-nums">
              <span className="text-2xl font-black tracking-tight sm:text-3xl">
                {inn1 ? `${inn1.runs}/${inn1.wickets}` : '0/0'}
              </span>
              <p className="text-xs font-semibold text-[#101522]/75">
                {inn1 ? `${inn1.overs} overs` : '0.0 overs'}
              </p>
            </div>
          </div>

          <div className="col-span-1 text-center text-xs font-black text-[#101522]/60">VS</div>

          <div className="col-span-5 text-right">
            <div className="flex items-center justify-end gap-2">
              <span className="text-sm font-extrabold">{match.teamBShort}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#101522] text-xs font-black text-[#B5F34D]">
                {match.teamBShort}
              </span>
            </div>
            <div className="mt-1 tabular-nums">
              {inn2 ? (
                <>
                  <span className="text-2xl font-black tracking-tight sm:text-3xl">
                    {inn2.runs}/{inn2.wickets}
                  </span>
                  <p className="text-xs font-semibold text-[#101522]/75">{inn2.overs} overs</p>
                </>
              ) : (
                <>
                  <span className="text-base font-bold text-[#101522]/80">Yet to bat</span>
                  <p className="text-xs font-semibold text-[#101522]/65">Target TBD</p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer: CRR, Target, Last 6 Balls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#101522]/15 pt-3">
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <div>
              <span className="block text-[10px] font-bold uppercase text-[#101522]/65">CRR</span>
              <strong className="text-sm font-black">{scoreboard.runRate.toFixed(2)}</strong>
            </div>
            {scoreboard.target !== undefined && (
              <div>
                <span className="block text-[10px] font-bold uppercase text-[#101522]/65">Target</span>
                <strong className="text-sm font-black">
                  {scoreboard.target} (Need {Math.max(0, scoreboard.target - scoreboard.runs)})
                </strong>
              </div>
            )}
          </div>

          <div>
            <span className="block text-[10px] font-bold uppercase text-[#101522]/65 text-right mb-1 tabular-nums">
              Over {displayOver}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-1" aria-label={`Over ${displayOver} deliveries`}>
              {currentOverBalls.map((b) => {
                let label = String(b.totalRuns);
                let style = 'bg-[#101522] text-[#F5F7FA]';
                if (b.isWicket) {
                  label = 'W';
                  style = 'bg-[#FF5B65] text-white font-black';
                } else if (b.extraType === 'wide') {
                  label = b.extras > 1 ? `${b.extras}WD` : 'WD';
                  style = 'bg-[#101522] text-[#72CDEB] font-bold';
                } else if (b.extraType === 'noball') {
                  label = b.totalRuns > 1 ? `${b.totalRuns}NB` : 'NB';
                  style = 'bg-[#101522] text-[#72CDEB] font-bold';
                } else if (b.runsOffBat === 6) {
                  label = '6';
                  style = 'bg-[#B5F34D] text-[#101522] font-black';
                } else if (b.runsOffBat === 4) {
                  label = '4';
                  style = 'bg-[#101522] text-[#54D4E8] font-black';
                } else if (b.totalRuns === 0) {
                  label = '•';
                }
                return (
                  <span
                    key={b.seq}
                    className={`flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-[11px] tabular-nums ${style}`}
                  >
                    {label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Tablet & Desktop: Real Over-by-Over Runs Chart */}
      <section
        aria-label="Runs per over chart"
        className="hidden md:flex md:col-span-5 flex-col justify-between rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 lg:p-5 min-w-0"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#F5F7FA]">Over-by-Over Runs</h2>
            <p className="text-[11px] text-[#A3ACBD]">
              {scoreboard.battingTeam} · Innings {scoreboard.innings}
            </p>
          </div>
          <span className="rounded-full bg-[#20283A] px-2.5 py-1 text-[11px] font-semibold text-[#54D4E8] tabular-nums">
            {scoreboard.overs} / {match.oversLimit}.0 ov
          </span>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div className="flex h-28 min-w-full w-max items-end gap-2.5 px-1">
            {overBars.map((bar) => {
              const pct = bar.missingEarlier
                ? 8
                : Math.max(8, Math.round((bar.runs / maxOverRuns) * 100));
              return (
                <div
                  key={bar.over}
                  title={
                    bar.missingEarlier
                      ? `Over ${bar.over}: earlier over outside live 20-ball window`
                      : `Over ${bar.over}: ${bar.runs} runs`
                  }
                  className="flex w-8 shrink-0 flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[11px] font-bold text-[#F5F7FA] tabular-nums">
                    {bar.missingEarlier ? '—' : bar.runs}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        bar.missingEarlier
                          ? 'bg-[#2B354B]/60'
                          : bar.runs >= 11
                            ? 'bg-gradient-to-t from-[#B5F34D]/60 to-[#B5F34D]'
                            : 'bg-gradient-to-t from-[#54D4E8]/40 to-[#54D4E8]'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-[#A3ACBD] tabular-nums whitespace-nowrap">
                    Ov {bar.over}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
