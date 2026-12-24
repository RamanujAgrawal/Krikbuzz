import React from 'react';
import { ArrowLeft, Bell, BellOff, Loader2, LogOut, Shield } from 'lucide-react';
import type { BallEvent, MatchState, User } from '../types';

interface ScoreboardHeaderProps {
  matchState: MatchState | null;
  recentBalls: BallEvent[];
  wsStatus: 'connected' | 'reconnecting' | 'offline';
  user: User | null;
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  onBackToMatches: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
}

export const ScoreboardHeader: React.FC<ScoreboardHeaderProps> = ({
  matchState,
  recentBalls,
  wsStatus,
  user,
  notificationsEnabled,
  onToggleNotifications,
  onBackToMatches,
  onOpenAuth,
  onLogout,
  onOpenAdmin,
}) => {
  const sb = matchState?.scoreboard;
  const match = matchState?.match;

  // Current over balls (chronological)
  const currentOverNum = sb ? Math.floor(sb.legalBalls / 6) + 1 : 1;
  const currentOverBalls = recentBalls
    .filter((b) => sb && b.innings === sb.innings && b.over === currentOverNum)
    .slice()
    .reverse();

  const teamShort =
    sb && match
      ? sb.battingTeam === match.teamA
        ? match.teamAShort
        : match.teamBShort
      : 'IND';

  const activeBatters = (matchState?.batters || []).filter((b) => !b.isOut).slice(-2);
  const currentBowler = (matchState?.bowlers || []).slice(-1)[0];

  return (
    <header className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#0B0F19]/95 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-3 py-2.5 sm:px-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToMatches}
              aria-label="Back to matches"
              className="rounded-xl border border-[#1E293B] bg-[#131B2E] p-1.5 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white truncate">
                  {match ? match.title : 'Krikbuzz Live'}
                </span>
              </div>
              {match && (
                <p className="text-[11px] text-slate-400 truncate">
                  {match.venue}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Connection Health Pill */}
            {wsStatus === 'connected' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-semibold text-[#10B981]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Live
              </span>
            )}
            {wsStatus === 'reconnecting' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#F59E0B]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Catching up...
              </span>
            )}
            {wsStatus === 'offline' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-1 text-[11px] font-semibold text-[#EF4444]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                Offline
              </span>
            )}

            <button
              type="button"
              onClick={onToggleNotifications}
              aria-label={notificationsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              title={notificationsEnabled ? 'Wicket alerts on' : 'Enable wicket alerts'}
              className={`rounded-xl border p-1.5 text-xs transition ${
                notificationsEnabled
                  ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
                  : 'border-[#1E293B] bg-[#131B2E] text-slate-400 hover:text-white'
              }`}
            >
              {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1.5 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/20"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131B2E] px-2.5 py-1.5">
                <span className="text-xs font-medium text-slate-200 max-w-[76px] truncate">
                  {user.name}
                </span>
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
                className="rounded-xl bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#0B0F19] hover:bg-emerald-400"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Sticky Scoreboard Card */}
        {sb ? (
          <div className="mt-2.5 rounded-2xl border border-[#1E293B] bg-[#131B2E] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Score Line */}
              <div>
                <div className="flex items-baseline gap-2.5 tabular-nums">
                  <span className="text-sm font-bold uppercase tracking-wider text-[#10B981]">
                    {teamShort}
                  </span>
                  <span className="text-2xl font-black tracking-tight text-white sm:text-3xl" aria-live="polite">
                    {sb.runs}/{sb.wickets}
                  </span>
                  <span className="text-sm font-medium text-slate-300">
                    ({sb.overs})
                  </span>
                  <span className="text-xs font-semibold text-slate-400">
                    CRR <strong className="text-slate-200">{sb.runRate.toFixed(2)}</strong>
                  </span>
                </div>
                {sb.target !== undefined && (
                  <p className="mt-0.5 text-xs font-medium text-[#F59E0B] tabular-nums">
                    Target {sb.target} · Need {Math.max(0, sb.target - sb.runs)} runs
                  </p>
                )}
              </div>

              {/* Current Over Strip (6 circular pills) */}
              <div className="flex items-center gap-1.5" aria-label="Current over deliveries">
                {Array.from({ length: Math.max(6, currentOverBalls.length) }, (_, idx) => {
                  const b = currentOverBalls[idx];
                  if (!b) {
                    return (
                      <span
                        key={`empty-${idx}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[#1E293B] text-[10px] text-slate-600"
                      />
                    );
                  }
                  let label = String(b.totalRuns);
                  let style = 'border-[#1E293B] bg-[#0B0F19] text-slate-200';
                  if (b.isWicket) {
                    label = 'W';
                    style = 'border-[#EF4444]/60 bg-[#EF4444]/20 text-[#EF4444] font-bold';
                  } else if (b.runsOffBat === 6) {
                    label = '6';
                    style = 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#F59E0B] font-bold';
                  } else if (b.runsOffBat === 4) {
                    label = '4';
                    style = 'border-[#3B82F6]/60 bg-[#3B82F6]/20 text-[#3B82F6] font-bold';
                  } else if (b.extraType === 'wide') {
                    label = 'Wd';
                    style = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
                  } else if (b.extraType === 'noball') {
                    label = 'Nb';
                    style = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
                  } else if (b.totalRuns === 0) {
                    label = '•';
                    style = 'border-[#1E293B] bg-[#0B0F19] text-slate-500';
                  }
                  return (
                    <span
                      key={b.seq}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] tabular-nums ${style}`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Mini Context Bar: Striker, Non-striker, Bowler */}
            {(activeBatters.length > 0 || currentBowler) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#1E293B] pt-2 text-[11px] text-slate-400 tabular-nums">
                {activeBatters.map((b, i) => (
                  <span key={b.name}>
                    <span className="text-slate-200 font-medium">{b.name}</span>{' '}
                    <strong className="text-white">{b.runs}{i === 0 ? '*' : ''}</strong>({b.balls})
                  </span>
                ))}
                {currentBowler && (
                  <span className="sm:ml-auto">
                    Bowler: <span className="text-slate-200 font-medium">{currentBowler.name}</span>{' '}
                    <strong className="text-white">
                      {currentBowler.wickets}/{currentBowler.runsConceded}
                    </strong>{' '}
                    ({currentBowler.overs})
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-2.5 h-20 animate-pulse rounded-2xl border border-[#1E293B] bg-[#131B2E]" />
        )}
      </div>
    </header>
  );
};
