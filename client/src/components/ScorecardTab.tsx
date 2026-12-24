import React from 'react';
import type { MatchState } from '../types';

interface ScorecardTabProps {
  matchState: MatchState | null;
}

export const ScorecardTab: React.FC<ScorecardTabProps> = ({ matchState }) => {
  if (!matchState) {
    return <div className="h-40 animate-pulse rounded-[20px] bg-[#171D2D]" />;
  }

  const { scoreboard, batters, bowlers } = matchState;

  return (
    <div className="space-y-4">
      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#F5F7FA]">
            {scoreboard.battingTeam} — Innings {scoreboard.innings}
          </h3>
          <span className="text-sm font-black text-[#54D4E8] tabular-nums">
            {scoreboard.runs}/{scoreboard.wickets} ({scoreboard.overs} ov)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#2B354B] text-[11px] text-[#A3ACBD]">
                <th className="py-2 font-semibold">Batter</th>
                <th className="py-2 text-right font-semibold">R</th>
                <th className="py-2 text-right font-semibold">B</th>
                <th className="py-2 text-right font-semibold">4s</th>
                <th className="py-2 text-right font-semibold">6s</th>
                <th className="py-2 text-right font-semibold">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B354B]/50">
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-[#A3ACBD]">
                    No batting records yet.
                  </td>
                </tr>
              ) : (
                batters.map((b) => (
                  <tr key={b.name}>
                    <td className="py-2.5 pr-2">
                      <p className="font-semibold text-[#F5F7FA]">
                        {b.name} {!b.isOut && <span className="text-[#B5F34D]">*</span>}
                      </p>
                      <p className="text-[10px] text-[#A3ACBD]">
                        {b.isOut ? b.dismissal : 'not out'}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-bold text-[#F5F7FA]">{b.runs}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{b.balls}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{b.fours}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{b.sixes}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{b.strikeRate}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4">
        <h3 className="mb-3 text-sm font-bold text-[#F5F7FA]">
          Bowling — {scoreboard.bowlingTeam}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#2B354B] text-[11px] text-[#A3ACBD]">
                <th className="py-2 font-semibold">Bowler</th>
                <th className="py-2 text-right font-semibold">O</th>
                <th className="py-2 text-right font-semibold">R</th>
                <th className="py-2 text-right font-semibold">W</th>
                <th className="py-2 text-right font-semibold">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B354B]/50">
              {bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-[#A3ACBD]">
                    No bowling records yet.
                  </td>
                </tr>
              ) : (
                bowlers.map((bw) => (
                  <tr key={bw.name}>
                    <td className="py-2.5 pr-2 font-semibold text-[#F5F7FA]">{bw.name}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{bw.overs}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{bw.runsConceded}</td>
                    <td className="py-2.5 text-right font-bold text-[#B5F34D]">{bw.wickets}</td>
                    <td className="py-2.5 text-right text-[#A3ACBD]">{bw.economy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
