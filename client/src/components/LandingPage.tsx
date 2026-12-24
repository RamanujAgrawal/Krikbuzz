import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bot,
  Calendar,
  Eye,
  Info,
  MessageSquare,
  Play,
  Radio,
  ShieldCheck,
  Trophy,
  Wifi,
} from 'lucide-react';
import type { MatchSummary, User } from '../types';

interface LandingPageProps {
  matches: MatchSummary[];
  user: User | null;
  initialSection?: 'home' | 'schedule' | 'about';
  onSelectMatch: (matchId: string) => void;
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  matches,
  user,
  initialSection = 'home',
  onSelectMatch,
  onNavigate,
}) => {
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'live' | 'upcoming'>('all');

  const scheduleMatches = matches.filter((m) => {
    if (m.status !== 'live' && m.status !== 'upcoming') return false;
    if (scheduleFilter === 'live') return m.status === 'live';
    if (scheduleFilter === 'upcoming') return m.status === 'upcoming';
    return true;
  });

  function scrollToSection(id: 'home' | 'schedule' | 'about') {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  React.useEffect(() => {
    if (initialSection !== 'home') {
      const t = window.setTimeout(() => scrollToSection(initialSection), 60);
      return () => clearTimeout(t);
    }
  }, [initialSection]);

  return (
    <div className="min-h-screen bg-[#070D0B] text-[#F5F7FA] selection:bg-[#B5F34D]/30">
      {/* Top Landing Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070D0B]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => scrollToSection('home')}
            className="flex items-center gap-2 text-left focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B5F34D]/40 bg-[#B5F34D]/15 text-[#B5F34D] font-black text-sm">
              K
            </span>
            <div>
              <span className="block text-sm font-black tracking-tight text-white leading-none">
                KRIKBUZZ
              </span>
              <span className="block text-[10px] font-bold tracking-[0.2em] text-[#B5F34D]">
                LIVE
              </span>
            </div>
          </button>

          {/* Center Nav Links */}
          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7 text-xs font-semibold">
            <button
              type="button"
              onClick={() => scrollToSection('home')}
              className="text-[#B5F34D] transition hover:text-[#B5F34D]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('schedule')}
              className="text-[#A3ACBD] transition hover:text-white"
            >
              Schedule
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="text-[#A3ACBD] transition hover:text-white"
            >
              About
            </button>
          </nav>

          {/* Right Auth / App CTA */}
          <div className="flex items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('/matches')}
                className="rounded-full bg-[#B5F34D] px-4 py-2 text-xs font-black text-[#070D0B] shadow-[0_0_20px_rgba(181,243,77,0.3)] transition hover:brightness-110"
              >
                Match Centre →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="rounded-full bg-[#B5F34D] px-4 py-2 text-xs font-black text-[#070D0B] shadow-[0_0_20px_rgba(181,243,77,0.3)] transition hover:brightness-110"
              >
                Sign In / Sign Up
              </button>
            )}
          </div>
        </div>

        {/* Mobile Quick Links */}
        <div className="flex md:hidden items-center justify-center gap-6 border-t border-white/5 py-2 text-xs font-semibold">
          <button type="button" onClick={() => scrollToSection('home')} className="text-[#B5F34D]">
            Home
          </button>
          <button type="button" onClick={() => scrollToSection('schedule')} className="text-[#A3ACBD]">
            Schedule
          </button>
          <button type="button" onClick={() => scrollToSection('about')} className="text-[#A3ACBD]">
            About
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="home"
        className="relative overflow-hidden border-b border-white/10 bg-[#070D0B]"
      >
        {/* Full-bleed 3D Hero Background */}
        <img
          src="/hero-cricket.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right sm:object-[75%_center] scale-105"
        />
        {/* Readability & Seamless Edge Gradients */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070D0B] via-[#070D0B]/80 to-[#070D0B]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070D0B] via-transparent to-[#070D0B]/40"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-24">
          <div className="max-w-xl space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#B5F34D]/30 bg-[#101A14]/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B5F34D] backdrop-blur-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#B5F34D]" />
              Real-Time Cricket · AI Match Centre
            </span>

            <h1 className="text-4xl font-black uppercase tracking-tight text-white sm:text-6xl leading-[1.02]">
              KRIKBUZZ <br />
              LIVE{' '}
              <span className="relative inline-block text-[#B5F34D] italic">
                2026
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 18"
                  className="absolute -bottom-2 left-0 w-full text-[#B5F34D]"
                  fill="none"
                >
                  <path
                    d="M4 12C45 4 125 3 176 9"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-slate-200/90 sm:text-base">
              Follow real live cricket fixtures and our always-live demo match in under a second. Get AI ball-by-ball commentary, over predictions, fan chat, and grounded match Q&amp;A.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/matches')}
                className="inline-flex items-center gap-2 rounded-full bg-[#B5F34D] px-6 py-3.5 text-sm font-black text-[#070D0B] shadow-[0_0_28px_rgba(181,243,77,0.35)] transition hover:brightness-110"
              >
                <Play className="h-4 w-4 fill-current" />
                Watch Live Matches
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('schedule')}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/40 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:border-[#B5F34D]/50"
              >
                View Schedule
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Schedule Section (Live & Upcoming Matches) */}
      <section id="schedule" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B5F34D]/15 text-[#B5F34D]">
              <Calendar className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-2xl font-black text-white">Match Schedule</h2>
              <p className="text-xs text-[#A3ACBD]">
                All live and upcoming cricket matches streaming on Krikbuzz Live
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 rounded-full border border-white/10 bg-[#101522] p-1">
            {(['all', 'live', 'upcoming'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setScheduleFilter(f)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold capitalize transition ${
                  scheduleFilter === f
                    ? 'bg-[#B5F34D] text-[#070D0B]'
                    : 'text-[#A3ACBD] hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {scheduleMatches.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101522] p-8 text-center text-sm text-[#A3ACBD]">
            No live or upcoming matches match this filter right now.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {scheduleMatches.map((m) => {
              const inn1 = m.inningsList?.find((i) => i.innings === 1);
              const inn2 = m.inningsList?.find((i) => i.innings === 2);
              const isDemo = m.source !== 'apish';

              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-[20px] border border-white/10 bg-[#101522] p-5 transition hover:border-[#B5F34D]/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            m.status === 'live'
                              ? 'bg-[#FF5B65] text-white'
                              : 'bg-[#54D4E8]/20 text-[#54D4E8]'
                          }`}
                        >
                          {m.status === 'live' && (
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                          )}
                          {m.status.toUpperCase()}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isDemo
                              ? 'bg-[#B5F34D]/15 text-[#B5F34D]'
                              : 'bg-[#54D4E8]/15 text-[#54D4E8]'
                          }`}
                        >
                          {isDemo ? 'DEMO' : 'REAL'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#A3ACBD] tabular-nums">
                        <Eye className="h-3 w-3 text-[#B5F34D]" />
                        {m.viewerCount}
                      </span>
                    </div>

                    <h3 className="mt-3 text-sm font-bold text-white">{m.title}</h3>
                    <p className="mt-0.5 text-[11px] text-[#A3ACBD]">
                      {m.format} · {m.venue}
                    </p>

                    <div className="mt-4 grid grid-cols-3 items-center gap-2 rounded-xl bg-[#171D2D] p-3 tabular-nums">
                      <div>
                        <p className="text-[11px] font-bold text-[#54D4E8]">{m.teamAShort}</p>
                        <p className="text-base font-black text-white">
                          {inn1 ? `${inn1.runs}/${inn1.wickets}` : m.status === 'upcoming' ? '—' : '0/0'}
                        </p>
                        {inn1 && <p className="text-[10px] text-[#A3ACBD]">({inn1.overs} ov)</p>}
                      </div>
                      <div className="text-center text-[11px] font-black text-[#A3ACBD]">VS</div>
                      <div className="text-right">
                        <p className="text-[11px] font-bold text-[#B5F34D]">{m.teamBShort}</p>
                        <p className="text-base font-black text-white">
                          {inn2
                            ? `${inn2.runs}/${inn2.wickets}`
                            : m.status === 'upcoming'
                              ? 'Upcoming'
                              : 'Yet to bat'}
                        </p>
                        {inn2 && <p className="text-[10px] text-[#A3ACBD]">({inn2.overs} ov)</p>}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#20283A] text-xs font-bold text-white transition hover:bg-[#B5F34D] hover:text-[#070D0B]"
                  >
                    {m.status === 'live' ? 'Watch Live' : 'Match Info'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* About Section (Public Info Users Must Know) */}
      <section id="about" className="border-t border-white/10 bg-[#0B1117]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#54D4E8]/15 text-[#54D4E8]">
              <Info className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-2xl font-black text-white">About Krikbuzz Live</h2>
              <p className="text-xs text-[#A3ACBD]">
                Everything you should know before entering a live match
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: <Radio className="h-5 w-5 text-[#B5F34D]" />,
                title: 'Real Matches & Always-Live Demo',
                desc: 'Follow real international & domestic fixtures synced live, plus an always-active Demo Match (id: demo) generating a new delivery every 2.5 seconds.',
              },
              {
                icon: <Trophy className="h-5 w-5 text-[#54D4E8]" />,
                title: 'Bet & Win Over Predictions',
                desc: 'Pick 0–5, 6–10, or 11+ runs before an over begins. Picks lock on the first ball of the over and award +10 points for exact hits or +3 for adjacent buckets.',
              },
              {
                icon: <Bot className="h-5 w-5 text-[#B5F34D]" />,
                title: 'Grounded AI Commentary & Q&A',
                desc: 'Every delivery gets non-blocking AI commentary, and Krikbuzz AI answers match questions strictly from stored ball records—never inventing stats.',
              },
              {
                icon: <MessageSquare className="h-5 w-5 text-[#54D4E8]" />,
                title: 'Respectful Fan Chat',
                desc: 'Join live fan chat inside Bet & Win. Automated moderation blocks abusive language (HTTP 422) and limits spam to 5 messages per 10 seconds.',
              },
              {
                icon: <Wifi className="h-5 w-5 text-[#B5F34D]" />,
                title: 'Zero-Miss Reconnect & Offline PWA',
                desc: 'If your mobile network drops, the app caches your scorecard offline and automatically replays every missed ball in sequence order when you reconnect.',
              },
              {
                icon: <ShieldCheck className="h-5 w-5 text-[#54D4E8]" />,
                title: 'Account & Security',
                desc: 'Guest fans can watch live scores and ask match AI freely. Sign up to predict overs, chat, track Exact Acc. in your Profile, or reset/change your password anytime.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[20px] border border-white/10 bg-[#101522] p-5 space-y-2.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#171D2D]">
                  {item.icon}
                </span>
                <h3 className="text-sm font-bold text-white">{item.title}</h3>
                <p className="text-xs leading-relaxed text-[#A3ACBD]">{item.desc}</p>
              </div>
            ))}
          </div>

          {/* Bottom CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[#B5F34D]/30 bg-gradient-to-r from-[#101A14] to-[#101522] p-6">
            <div className="flex items-center gap-3">
              <Bell className="h-5 w-5 text-[#B5F34D]" />
              <div>
                <p className="text-sm font-bold text-white">Ready for matchday?</p>
                <p className="text-xs text-[#A3ACBD]">
                  Sign in or create a free fan account to predict overs and climb the leaderboard.
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(user ? '/matches' : '/signup')}
                className="rounded-full bg-[#B5F34D] px-5 py-2.5 text-xs font-black text-[#070D0B] transition hover:brightness-110"
              >
                {user ? 'Go to Matches' : 'Create Free Account'}
              </button>
              <button
                type="button"
                onClick={() => onSelectMatch('demo')}
                className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white hover:border-[#54D4E8]"
              >
                Try Demo Match
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
