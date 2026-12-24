import React from 'react';
import { Bell, BellOff, LogOut, Play, Radio, WifiOff } from 'lucide-react';
import type { BallEvent, MatchState, User } from '../types';

interface ScoreboardHeaderProps {
  matchState: MatchState | null;
  recentBalls: BallEvent[];
  wsStatus: 'connected' | 'reconnecting' | 'offline';
  user: User | null;
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSimulateBall: () => void;
  simulating: boolean;
}

export const ScoreboardHeader: React.FC<ScoreboardHeaderProps> = ({
  matchState,
  recentBalls,
  wsStatus,
  user,
  notificationsEnabled,
  onToggleNotifications,
  onOpenAuth,
  onLogout,
  onSimulateBall,
  simulating,
}) => {
  const sb = matchState?.scoreboard;
  const match = matchState?.match;
  const lastSix = recentBalls.slice(0, 6).reverse();

  return (
    <header className="sticky top-0 z-30 border-b border-pitch-700/80 bg-pitch-900/95 backdrop-blur-md">
      <div className="mx-auto max-w-5xl px-3 py-3 sm:px-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-sm font-black text-pitch-950">
              K
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                  Krikbuzz Live
                </h1>
                {wsStatus === 'connected' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                    <Radio className="h-3 w-3 animate-pulse" /> LIVE
                  </span>
                )}
                {wsStatus === 'reconnecting' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    RECONNECTING
                  </span>
                )}
                {wsStatus === 'offline' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                    <WifiOff className="h-3 w-3" /> OFFLINE
                  </span>
                )}
              </div>
              {match && (
                <p className="text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-none">
                  {match.title} • {match.venue}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-label={notificationsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              title={notificationsEnabled ? 'Wicket alerts on' : 'Enable wicket alerts'}
              className={`rounded-xl border p-2 text-xs transition ${
                notificationsEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-pitch-700 bg-pitch-800 text-slate-400 hover:text-white'
              }`}
            >
              {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={onSimulateBall}
                disabled={simulating}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-pitch-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Simulate</span> Ball
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-pitch-700 bg-pitch-800 px-2.5 py-1.5">
                <span className="text-xs font-medium text-slate-200 max-w-[90px] truncate">
                  {user.name}
                </span>
                {user.role === 'admin' && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                    Admin
                  </span>
                )}
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Log out"
                  className="ml-1 text-slate-400 hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-pitch-950 hover:bg-emerald-400"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Main Scoreboard Strip */}
        {sb ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pitch-700/80 bg-pitch-950/90 px-4 py-3">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-sm font-semibold uppercase tracking-wider text-emerald-400">
                  {sb.battingTeam}
                </span>
                <span className="text-2xl font-black tracking-tight text-white sm:text-3xl" aria-live="polite">
                  {sb.runs}/{sb.wickets}
                </span>
                <span className="text-sm font-medium text-slate-300">
                  ({sb.overs} ov)
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span>CRR: <strong className="text-slate-200">{sb.runRate.toFixed(2)}</strong></span>
                <span>Innings {sb.innings} of 2</span>
                {sb.target !== undefined && (
                  <span className="text-amber-300 font-medium">
                    Target: {sb.target} (Need {Math.max(0, sb.target - sb.runs)})
                  </span>
                )}
              </div>
            </div>

            {/* Last 6 balls pills */}
            <div className="flex items-center gap-1.5" aria-label="Recent deliveries">
              {lastSix.map((b) => {
                let label = String(b.totalRuns);
                let style = 'border-pitch-700 bg-pitch-800 text-slate-200';
                if (b.isWicket) {
                  label = 'W';
                  style = 'border-rose-500/60 bg-rose-500/20 text-rose-300 font-bold';
                } else if (b.runsOffBat === 6) {
                  label = '6';
                  style = 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 font-bold';
                } else if (b.runsOffBat === 4) {
                  label = '4';
                  style = 'border-amber-500/60 bg-amber-500/20 text-amber-300 font-bold';
                } else if (b.extraType === 'wide') {
                  label = `${b.extras}wd`;
                  style = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
                } else if (b.extraType === 'noball') {
                  label = `${b.totalRuns}nb`;
                  style = 'border-sky-500/40 bg-sky-500/15 text-sky-300';
                } else if (b.totalRuns === 0) {
                  label = '•';
                  style = 'border-pitch-700 bg-pitch-900 text-slate-500';
                }
                return (
                  <span
                    key={b.seq}
                    className={`flex h-7 min-w-[28px] items-center justify-center rounded-lg border px-1.5 text-xs ${style}`}
                  >
                    {label}
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-3 h-16 animate-pulse rounded-2xl bg-pitch-800/60" />
        )}
      </div>
    </header>
  );
};
