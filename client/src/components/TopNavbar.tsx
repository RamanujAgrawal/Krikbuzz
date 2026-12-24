import React from 'react';
import { Bell, BellOff, Home, Loader2, LogOut, Shield, Trophy, Tv, User as UserIcon } from 'lucide-react';
import type { User } from '../types';

export type NavPage = 'home' | 'matches' | 'match' | 'leaderboard' | 'profile';

interface TopNavbarProps {
  currentPage: NavPage;
  wsStatus: 'connected' | 'reconnecting' | 'offline';
  user: User | null;
  notificationsEnabled: boolean;
  onNavigate: (path: string) => void;
  onToggleNotifications: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  currentPage,
  wsStatus,
  user,
  notificationsEnabled,
  onNavigate,
  onToggleNotifications,
  onOpenAdmin,
  onLogout,
}) => {
  const links: Array<{ id: NavPage; label: string; path: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', path: '/', icon: <Home className="h-3.5 w-3.5" /> },
    { id: 'matches', label: 'Matches', path: '/matches', icon: <Tv className="h-3.5 w-3.5" /> },
    { id: 'leaderboard', label: 'Leaderboard', path: '/leaderboard', icon: <Trophy className="h-3.5 w-3.5" /> },
    { id: 'profile', label: 'Profile', path: '/profile', icon: <UserIcon className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#2B354B]/70 bg-[#101522]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:px-4">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex shrink-0 items-center gap-1.5 text-left focus:outline-none"
        >
          <span className="text-sm font-black tracking-tight text-[#F5F7FA] sm:text-lg">
            KRIKBUZZ
          </span>
          <span className="rounded-md bg-[#B5F34D] px-1.5 py-0.5 text-[10px] font-black tracking-wider text-[#101522] sm:text-[11px]">
            LIVE
          </span>
        </button>

        {/* Desktop Nav Links (>= 1024px so tablet never clips) */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
          {links.map((l) => {
            const active =
              currentPage === l.id || (currentPage === 'match' && l.id === 'matches');
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => onNavigate(l.path)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#20283A] text-[#B5F34D]'
                    : 'text-[#A3ACBD] hover:bg-[#171D2D] hover:text-[#F5F7FA]'
                }`}
              >
                {l.icon}
                {l.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* WS Health Pill */}
          {wsStatus === 'connected' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B5F34D]/30 bg-[#B5F34D]/10 px-2.5 py-1 text-[11px] font-semibold text-[#B5F34D]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#B5F34D]" />
              Live
            </span>
          )}
          {wsStatus === 'reconnecting' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#F59E0B]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Syncing
            </span>
          )}
          {wsStatus === 'offline' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5B65]/40 bg-[#FF5B65]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FF5B65]">
              Offline
            </span>
          )}

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={notificationsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
            title={notificationsEnabled ? 'Wicket alerts on' : 'Enable wicket alerts'}
            className={`rounded-full border p-1.5 transition ${
              notificationsEnabled
                ? 'border-[#B5F34D]/40 bg-[#B5F34D]/15 text-[#B5F34D]'
                : 'border-[#2B354B] bg-[#171D2D] text-[#A3ACBD] hover:text-white'
            }`}
          >
            {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/20"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1.5 rounded-full border border-[#2B354B] bg-[#171D2D] px-2.5 py-1">
              <span className="hidden sm:inline text-xs font-medium text-[#F5F7FA] max-w-[84px] truncate">
                {user.name}
              </span>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                title={`Sign out (${user.name})`}
                className="text-[#A3ACBD] hover:text-[#FF5B65]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="rounded-full bg-[#B5F34D] px-3.5 py-1.5 text-xs font-bold text-[#101522] transition hover:brightness-110"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
