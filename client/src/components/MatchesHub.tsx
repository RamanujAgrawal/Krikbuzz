import React, { useEffect, useState } from 'react';
import { Eye, LogOut, Shield, ChevronRight } from 'lucide-react';
import type { MatchSummary, User } from '../types';

interface MatchesHubProps {
  user: User | null;
  onSelectMatch: (matchId: string) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
}

export const MatchesHub: React.FC<MatchesHubProps> = ({
  user,
  onSelectMatch,
  onOpenAuth,
  onLogout,
  onOpenAdmin,
}) => {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/matches');
        if (res.ok && active) {
          const data = await res.json();
          setMatches(data.matches || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold text-[#F5F7FA]">Live & Featured Matches</h1>
        <span className="text-xs text-[#A3ACBD]">Tap a match to enter</span>
      </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
            {[1, 2].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl border border-[#1E293B] bg-[#131B2E]" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-10 text-center text-sm text-slate-400">
            No matches are currently active. Check back soon!
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {matches.map((m) => {
              const inn1 = m.inningsList?.find((i) => i.innings === 1);
              const inn2 = m.inningsList?.find((i) => i.innings === 2);
              const activeSb = m.scoreboard;
              const isDemo = m.source !== 'sportmonks';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  className="group w-full rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 text-left transition hover:border-[#54D4E8]/60"
                >
                  {/* Header row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          m.status === 'live'
                            ? 'bg-[#FF5B65] text-white'
                            : m.status === 'upcoming'
                              ? 'bg-[#54D4E8]/20 text-[#54D4E8]'
                              : 'bg-[#20283A] text-[#A3ACBD]'
                        }`}
                      >
                        {m.status === 'live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
                        {m.status.toUpperCase()}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isDemo
                            ? 'bg-[#B5F34D]/15 text-[#B5F34D]'
                            : 'bg-[#54D4E8]/15 text-[#54D4E8]'
                        }`}
                      >
                        {isDemo ? 'DEMO MATCH' : 'REAL MATCH'}
                      </span>
                    </div>
                    <span className="rounded-lg bg-[#20283A] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#A3ACBD]">
                      {m.format}
                    </span>
                  </div>

                  {/* Two stacked team rows */}
                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#1E293B] px-2 py-0.5 text-xs font-bold text-white">
                          {m.teamAShort}
                        </span>
                        <span className="text-sm font-medium text-slate-200">{m.teamA}</span>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-white">
                        {inn1 ? `${inn1.runs}/${inn1.wickets}` : '0/0'}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          ({inn1 ? inn1.overs : '0.0'})
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#1E293B] px-2 py-0.5 text-xs font-bold text-white">
                          {m.teamBShort}
                        </span>
                        <span className="text-sm font-medium text-slate-200">{m.teamB}</span>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-white">
                        {inn2 ? `${inn2.runs}/${inn2.wickets}` : 'Yet to bat'}{' '}
                        {inn2 && (
                          <span className="text-xs font-normal text-slate-400">({inn2.overs})</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-4 flex items-center justify-between border-t border-[#1E293B] pt-3 text-xs text-slate-400">
                    <span className="tabular-nums">
                      CRR <strong className="text-slate-200">{activeSb ? activeSb.runRate.toFixed(2) : '0.00'}</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 tabular-nums text-slate-300">
                        <Eye className="h-3.5 w-3.5 text-[#10B981]" />
                        {m.viewerCount}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-[#10B981]" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
    </div>
  );
};
