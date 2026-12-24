import React from 'react';
import { ArrowRight, Bot, MessageSquare, Play, Radio, Trophy } from 'lucide-react';
import type { MatchSummary } from '../types';

interface HomeViewProps {
  demoMatch: MatchSummary | null;
  onWatchDemo: () => void;
  onNavigate: (path: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ demoMatch, onWatchDemo, onNavigate }) => {
  const inn1 = demoMatch?.inningsList?.find((i) => i.innings === 1);
  const inn2 = demoMatch?.inningsList?.find((i) => i.innings === 2);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      {/* Hero Card */}
      <section className="rounded-[22px] border border-[#2B354B]/70 bg-gradient-to-br from-[#171D2D] via-[#171D2D] to-[#20283A] p-6 sm:p-8 shadow-xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5B65]/15 px-3 py-1 text-[11px] font-bold text-[#FF5B65]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF5B65]" />
          REAL-TIME CRICKET + AI
        </span>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-[#F5F7FA] sm:text-4xl">
          Every ball. <br className="sm:hidden" />
          Every moment. <span className="text-[#B5F34D]">Live.</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[#A3ACBD]">
          Sub-second WebSocket score updates, AI ball-by-ball commentary, over predictions, moderated fan chat, and grounded match Q&amp;A.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onWatchDemo}
            className="inline-flex items-center gap-2 rounded-full bg-[#B5F34D] px-6 py-3 text-sm font-black text-[#101522] transition hover:brightness-110"
          >
            Watch Live Demo Match
            <Play className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/matches')}
            className="inline-flex items-center gap-2 rounded-full border border-[#2B354B] bg-[#20283A] px-5 py-3 text-sm font-semibold text-[#F5F7FA] hover:border-[#54D4E8]"
          >
            All Matches
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Live Match Snapshot Card */}
      {demoMatch && (
        <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5B65] px-2.5 py-0.5 text-[11px] font-bold text-white">
              LIVE
            </span>
            <span className="text-xs font-semibold text-[#A3ACBD]">
              {demoMatch.title}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 items-center gap-3 tabular-nums">
            <div>
              <p className="text-xs font-bold text-[#54D4E8]">{demoMatch.teamAShort}</p>
              <p className="text-xl font-black text-[#F5F7FA]">
                {inn1 ? `${inn1.runs}/${inn1.wickets}` : '0/0'}
              </p>
              <p className="text-[11px] text-[#A3ACBD]">
                ({inn1 ? inn1.overs : '0.0'} ov)
              </p>
            </div>
            <div className="text-center text-xs font-black text-[#A3ACBD]">VS</div>
            <div className="text-right">
              <p className="text-xs font-bold text-[#B5F34D]">{demoMatch.teamBShort}</p>
              <p className="text-xl font-black text-[#F5F7FA]">
                {inn2 ? `${inn2.runs}/${inn2.wickets}` : 'Yet to bat'}
              </p>
              {inn2 && <p className="text-[11px] text-[#A3ACBD]">({inn2.overs} ov)</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={onWatchDemo}
            className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[#2B354B] bg-[#20283A] text-xs font-bold text-[#F5F7FA] transition hover:border-[#54D4E8]"
          >
            View Match <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Features */}
      <section>
        <h2 className="mb-3 text-sm font-bold text-[#F5F7FA]">Features</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { icon: <Radio className="h-5 w-5 text-[#54D4E8]" />, label: 'Live Commentary' },
            { icon: <Bot className="h-5 w-5 text-[#B5F34D]" />, label: 'AI Assistant' },
            { icon: <Trophy className="h-5 w-5 text-[#F59E0B]" />, label: 'Predictions' },
            { icon: <MessageSquare className="h-5 w-5 text-[#54D4E8]" />, label: 'Fan Chat' },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={onWatchDemo}
              className="flex flex-col items-center gap-2 rounded-[18px] border border-[#2B354B]/70 bg-[#171D2D] p-4 text-center transition hover:border-[#54D4E8]/50"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#20283A]">
                {f.icon}
              </span>
              <span className="text-xs font-semibold text-[#F5F7FA]">{f.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
