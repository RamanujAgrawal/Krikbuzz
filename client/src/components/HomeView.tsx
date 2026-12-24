import React from 'react';
import { ArrowRight, Bot, Eye, MessageSquare, Play, Radio, Trophy } from 'lucide-react';
import type { MatchSummary } from '../types';

interface HomeViewProps {
  matches: MatchSummary[];
  onSelectMatch: (matchId: string) => void;
  onNavigate: (path: string) => void;
}

const MatchSnapshotCard: React.FC<{
  m: MatchSummary;
  onSelect: (id: string) => void;
}> = ({ m, onSelect }) => {
  const inn1 = m.inningsList?.find((i) => i.innings === 1);
  const inn2 = m.inningsList?.find((i) => i.innings === 2);
  const isDemo = m.source !== 'apish';

  return (
    <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 sm:p-5 flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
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
          <span className="inline-flex items-center gap-1 text-[11px] text-[#A3ACBD] tabular-nums">
            <Eye className="h-3 w-3 text-[#B5F34D]" />
            {m.viewerCount}
          </span>
        </div>

        <p className="mt-2.5 text-xs font-semibold text-[#A3ACBD] truncate">{m.title}</p>

        <div className="mt-3 grid grid-cols-3 items-center gap-2 tabular-nums">
          <div>
            <p className="text-xs font-bold text-[#54D4E8]">{m.teamAShort}</p>
            <p className="text-lg font-black text-[#F5F7FA]">
              {inn1 ? `${inn1.runs}/${inn1.wickets}` : m.status === 'upcoming' ? '—' : '0/0'}
            </p>
            {inn1 && <p className="text-[11px] text-[#A3ACBD]">({inn1.overs} ov)</p>}
          </div>
          <div className="text-center text-xs font-black text-[#A3ACBD]">VS</div>
          <div className="text-right">
            <p className="text-xs font-bold text-[#B5F34D]">{m.teamBShort}</p>
            <p className="text-lg font-black text-[#F5F7FA]">
              {inn2
                ? `${inn2.runs}/${inn2.wickets}`
                : m.status === 'upcoming'
                  ? 'Upcoming'
                  : 'Yet to bat'}
            </p>
            {inn2 && <p className="text-[11px] text-[#A3ACBD]">({inn2.overs} ov)</p>}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onSelect(m.id)}
        className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[#2B354B] bg-[#20283A] text-xs font-bold text-[#F5F7FA] transition hover:border-[#54D4E8]"
      >
        View Match <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  matches,
  onSelectMatch,
  onNavigate,
}) => {
  const demoMatch = matches.find((m) => m.id === 'demo' || m.source === 'simulator') || null;
  const realMatches = matches.filter((m) => m.source === 'apish');
  const realLive = realMatches.filter((m) => m.status === 'live');
  const realUpcoming = realMatches.filter((m) => m.status === 'upcoming');
  const realCompleted = realMatches.filter((m) => m.status === 'completed').slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-7">
      {/* Hero Card */}
      <section className="rounded-[22px] border border-[#2B354B]/70 bg-gradient-to-br from-[#171D2D] via-[#171D2D] to-[#20283A] p-6 sm:p-8 shadow-xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5B65]/15 px-3 py-1 text-[11px] font-bold text-[#FF5B65]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF5B65]" />
          REAL-TIME CRICKET + AI
        </span>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-[#F5F7FA] sm:text-4xl">
          Every ball. Every moment. <span className="text-[#B5F34D]">Live.</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[#A3ACBD]">
          Follow real live cricket fixtures alongside our always-live demo match — with WebSocket ball-by-ball updates, over predictions, fan chat, and grounded AI Q&amp;A.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onSelectMatch('demo')}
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

      {/* 1. Real Live Matches */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#F5F7FA]">Real Live Matches</h2>
          <span className="text-xs text-[#54D4E8] font-semibold">API.SH (Cricbuzz)</span>
        </div>
        {realLive.length === 0 ? (
          <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-5 text-xs text-[#A3ACBD]">
            No real live matches active right now (or `CRICKET_API_KEY` is not configured). Jump into the always-live Demo Match below!
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {realLive.map((m) => (
              <MatchSnapshotCard key={m.id} m={m} onSelect={onSelectMatch} />
            ))}
          </div>
        )}
      </section>

      {/* 2. Always-accessible Demo Match */}
      {demoMatch && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[#F5F7FA]">Always-Live Demo Match</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <MatchSnapshotCard m={demoMatch} onSelect={onSelectMatch} />
          </div>
        </section>
      )}

      {/* 3. Upcoming Matches */}
      {realUpcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[#F5F7FA]">Upcoming Matches</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {realUpcoming.map((m) => (
              <MatchSnapshotCard key={m.id} m={m} onSelect={onSelectMatch} />
            ))}
          </div>
        </section>
      )}

      {/* 4. Recently Completed Matches */}
      {realCompleted.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[#F5F7FA]">Recently Completed</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {realCompleted.map((m) => (
              <MatchSnapshotCard key={m.id} m={m} onSelect={onSelectMatch} />
            ))}
          </div>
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
              onClick={() => onSelectMatch('demo')}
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
