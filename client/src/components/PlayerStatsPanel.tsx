import React from 'react';
import { Sparkles } from 'lucide-react';
import type { InningsSummary, MatchState } from '../types';

interface PlayerStatsPanelProps {
  matchState: MatchState | null;
  summaries: InningsSummary[];
}

export const PlayerStatsPanel: React.FC<PlayerStatsPanelProps> = ({ matchState, summaries }) => {
  const batters = (matchState?.batters || []).filter((b) => !b.isOut).slice(-2);
  const bowler = (matchState?.bowlers || []).slice(-1)[0];

  return (
    <div className="space-y-4">
      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#F5F7FA]">Players</h2>
          <span className="text-[11px] font-semibold text-[#54D4E8]">Live Crease</span>
        </div>

        {batters.length === 0 ? (
          <p className="text-xs text-[#A3ACBD]">Waiting for first delivery...</p>
        ) : (
          <div className="space-y-2.5">
            {batters.map((b, idx) => (
              <div
                key={b.name}
                className="flex items-center justify-between rounded-2xl bg-[#20283A] px-3.5 py-2.5 text-xs tabular-nums"
              >
                <div>
                  <p className="font-semibold text-[#F5F7FA]">
                    {b.name} {idx === 0 ? <span className="text-[#B5F34D]">*</span> : ''}
                  </p>
                  <p className="text-[11px] text-[#A3ACBD]">
                    {b.fours}×4 · {b.sixes}×6 · SR {b.strikeRate}
                  </p>
                </div>
                <span className="text-sm font-black text-[#F5F7FA]">
                  {b.runs} <span className="text-xs font-normal text-[#A3ACBD]">({b.balls})</span>
                </span>
              </div>
            ))}
          </div>
        )}

        {bowler && (
          <div className="mt-4">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#A3ACBD]">
              Bowler
            </h3>
            <div className="flex items-center justify-between rounded-2xl bg-[#20283A] px-3.5 py-2.5 text-xs tabular-nums">
              <div>
                <p className="font-semibold text-[#F5F7FA]">{bowler.name}</p>
                <p className="text-[11px] text-[#A3ACBD]">Econ {bowler.economy}</p>
              </div>
              <span className="font-bold text-[#54D4E8]">
                {bowler.wickets}/{bowler.runsConceded}{' '}
                <span className="text-[#A3ACBD] font-normal">({bowler.overs})</span>
              </span>
            </div>
          </div>
        )}
      </section>

      {/* G2 Innings Break Summary */}
      {summaries.map((sum) => (
        <section
          key={sum.innings}
          className="rounded-[20px] border border-[#B5F34D]/30 bg-[#171D2D] p-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B5F34D]">
            <Sparkles className="h-4 w-4" />
            Innings {sum.innings} Recap
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#F5F7FA]">{sum.summary}</p>
          <ul className="mt-2 space-y-1 text-[11px] text-[#A3ACBD] list-disc pl-4">
            {sum.highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
