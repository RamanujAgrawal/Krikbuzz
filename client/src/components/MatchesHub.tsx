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
    <div className="min-h-screen bg-[#0B0F19]">
      <header className="border-b border-[#1E293B] bg-[#131B2E]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10B981] text-sm font-black text-[#0B0F19]">
              K
            </span>
            <span className="text-base font-bold text-white">Krikbuzz Live</span>
          </div>

          <div className="flex items-center gap-2">
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-1.5 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/20"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3 py-1.5">
                <span className="text-xs font-medium text-slate-200">{user.name}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Log out"
                  className="text-slate-400 hover:text-[#EF4444]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-[#0B0F19] hover:bg-emerald-400"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-bold text-white">Live & Featured Matches</h1>
          <span className="text-xs text-slate-400">Tap a match to enter</span>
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
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  className="group w-full rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4 text-left transition hover:border-[#10B981]/60"
                >
                  {/* Header row */}
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EF4444]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#EF4444]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#EF4444]" />
                      {m.status === 'live' ? 'LIVE' : m.status.toUpperCase()}
                    </span>
                    <span className="rounded-lg bg-[#1E293B] px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-300">
                      {m.format} / {m.id.toUpperCase()}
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
      </main>
    </div>
  );
};
