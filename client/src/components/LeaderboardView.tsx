import React, { useState } from 'react';
import { Crown, MessageSquare, Trophy, Zap } from 'lucide-react';
import { PredictTab } from './PredictTab';
import { ChatTab } from './ChatTab';
import type {
  ChatMessage,
  LeaderboardEntry,
  MatchState,
  MatchSummary,
  PredictionRecord,
  User,
} from '../types';

interface LeaderboardViewProps {
  matchId: string;
  matches: MatchSummary[];
  matchState: MatchState | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  onSelectMatchId: (id: string) => void;
  onOpenAuth: () => void;
  onPredictionSubmitted: () => void;
}

type BetSubTab = 'predict' | 'leaderboard' | 'chat';

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  matchId,
  matches,
  matchState,
  myPredictions,
  leaderboard,
  messages,
  user,
  token,
  onSelectMatchId,
  onOpenAuth,
  onPredictionSubmitted,
}) => {
  const [mobileSubTab, setMobileSubTab] = useState<BetSubTab>('predict');
  const liveMatches = matches.filter((m) => m.status === 'live');
  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3, 10);

  const LeaderboardSection = (
    <section className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#B5F34D]" />
          <h2 className="text-base font-bold text-[#F5F7FA]">Leaderboard</h2>
        </div>
        <span className="rounded-full bg-[#20283A] px-2.5 py-0.5 text-[11px] font-semibold text-[#54D4E8]">
          {matchState?.match.teamAShort || 'IND'} vs {matchState?.match.teamBShort || 'AUS'}
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#A3ACBD]">
          No predictions scored yet. Lock in the next over!
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            {[1, 0, 2].map((posIdx) => {
              const entry = top3[posIdx];
              if (!entry) return <div key={posIdx} />;
              const isFirst = posIdx === 0;
              return (
                <div
                  key={entry.userId}
                  className={`flex flex-col items-center rounded-2xl border p-3 text-center tabular-nums ${
                    isFirst
                      ? 'border-[#B5F34D]/50 bg-[#20283A] shadow-lg'
                      : 'border-[#2B354B]/70 bg-[#101522]'
                  }`}
                >
                  {isFirst && <Crown className="mb-1 h-4 w-4 text-[#F59E0B]" />}
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#171D2D] text-xs font-black text-[#54D4E8]">
                    {entry.name.charAt(0).toUpperCase()}
                  </span>
                  <p className="mt-1.5 w-full truncate text-xs font-bold text-[#F5F7FA]">
                    {entry.name}
                  </p>
                  <p className="text-base font-black text-[#B5F34D]">{entry.points}</p>
                  <span className="text-[10px] text-[#A3ACBD]">
                    {posIdx === 0 ? '1st' : posIdx === 1 ? '2nd' : '3rd'}
                  </span>
                </div>
              );
            })}
          </div>

          {rest.length > 0 && (
            <div className="space-y-1.5">
              {rest.map((entry, idx) => (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs tabular-nums ${
                    user?.id === entry.userId
                      ? 'bg-[#B5F34D]/10 border border-[#B5F34D]/30'
                      : 'bg-[#20283A]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-[#A3ACBD] w-5">#{idx + 4}</span>
                    <span className="font-semibold text-[#F5F7FA]">{entry.name}</span>
                  </div>
                  <span className="font-bold text-[#B5F34D]">{entry.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 space-y-5">
      {/* Header + Match Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B5F34D] text-[#101522]">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-black text-[#F5F7FA]">Bet &amp; Win</h1>
            <p className="text-xs text-[#A3ACBD]">
              Predict over runs, climb the leaderboard, and chat live
            </p>
          </div>
        </div>

        {liveMatches.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="bet-match-select" className="text-xs font-semibold text-[#A3ACBD]">
              Match:
            </label>
            <select
              id="bet-match-select"
              value={matchId}
              onChange={(e) => onSelectMatchId(e.target.value)}
              className="rounded-full border border-[#2B354B] bg-[#171D2D] px-3.5 py-1.5 text-xs font-semibold text-[#F5F7FA] focus:border-[#54D4E8] focus:outline-none"
            >
              {liveMatches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === 'demo' ? `DEMO · ${m.title}` : m.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Mobile/Tablet Sub-tabs (< 1024px) */}
      <div className="flex gap-1.5 rounded-full border border-[#2B354B]/70 bg-[#171D2D] p-1 lg:hidden">
        {(
          [
            { id: 'predict', label: 'Predictions', icon: <Zap className="h-3.5 w-3.5" /> },
            { id: 'leaderboard', label: 'Leaderboard', icon: <Trophy className="h-3.5 w-3.5" /> },
            { id: 'chat', label: 'Fan Chat', icon: <MessageSquare className="h-3.5 w-3.5" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileSubTab(t.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition ${
              mobileSubTab === t.id
                ? 'bg-[#B5F34D] text-[#101522]'
                : 'text-[#A3ACBD] hover:text-[#F5F7FA]'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Mobile/Tablet Active Panel */}
      <div className="lg:hidden">
        {mobileSubTab === 'predict' && (
          <PredictTab
            matchState={matchState}
            myPredictions={myPredictions}
            leaderboard={leaderboard}
            user={user}
            token={token}
            showLeaderboard={false}
            onOpenAuth={onOpenAuth}
            onPredictionSubmitted={onPredictionSubmitted}
          />
        )}
        {mobileSubTab === 'leaderboard' && LeaderboardSection}
        {mobileSubTab === 'chat' && (
          <ChatTab
            matchId={matchId}
            messages={messages}
            user={user}
            token={token}
            showLeaderboard={false}
            onOpenAuth={onOpenAuth}
          />
        )}
      </div>

      {/* Desktop 2-Column Layout (>= 1024px): Predictions + Leaderboard | Fan Chat */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          <PredictTab
            matchState={matchState}
            myPredictions={myPredictions}
            leaderboard={leaderboard}
            user={user}
            token={token}
            showLeaderboard={false}
            onOpenAuth={onOpenAuth}
            onPredictionSubmitted={onPredictionSubmitted}
          />
          {LeaderboardSection}
        </div>
        <aside className="lg:col-span-5 lg:sticky lg:top-20">
          <ChatTab
            matchId={matchId}
            messages={messages}
            user={user}
            token={token}
            showLeaderboard={false}
            onOpenAuth={onOpenAuth}
          />
        </aside>
      </div>
    </div>
  );
};
