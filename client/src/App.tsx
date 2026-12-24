import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Trophy, Tv, User as UserIcon } from 'lucide-react';
import { TopNavbar, type NavPage } from './components/TopNavbar';
import { ScoreboardHero } from './components/ScoreboardHero';
import { PlayerStatsPanel } from './components/PlayerStatsPanel';
import { FeedTab } from './components/FeedTab';
import { ScorecardTab } from './components/ScorecardTab';
import { PredictTab } from './components/PredictTab';
import { ChatTab } from './components/ChatTab';
import { AskTab } from './components/AskTab';
import { HomeView } from './components/HomeView';
import { MatchesHub } from './components/MatchesHub';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileView } from './components/ProfileView';
import { AuthScreen } from './components/AuthScreen';
import { AdminDrawer } from './components/AdminDrawer';
import type {
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchState,
  MatchSummary,
  PredictionRecord,
  User,
} from './types';

type MatchTab = 'overview' | 'commentary' | 'scorecard' | 'predictions' | 'chat' | 'ask';
type DesktopCentreTab = 'commentary' | 'predictions' | 'scorecard';

type RouteView =
  | { kind: 'home' }
  | { kind: 'matches' }
  | { kind: 'match'; matchId: string }
  | { kind: 'leaderboard' }
  | { kind: 'profile' }
  | { kind: 'login' }
  | { kind: 'signup' };

const CACHE_STATE_KEY = 'krikbuzz_cached_state';
const CACHE_BALLS_KEY = 'krikbuzz_cached_balls';
const AUTH_TOKEN_KEY = 'krikbuzz_token';
const AUTH_USER_KEY = 'krikbuzz_user';

function parseRoute(pathname: string): RouteView {
  if (pathname === '/login') return { kind: 'login' };
  if (pathname === '/signup') return { kind: 'signup' };
  if (pathname === '/matches') return { kind: 'matches' };
  if (pathname === '/leaderboard') return { kind: 'leaderboard' };
  if (pathname === '/profile') return { kind: 'profile' };
  const matchPrefix = pathname.match(/^\/matches\/([^/]+)$/);
  if (matchPrefix) return { kind: 'match', matchId: matchPrefix[1] };
  return { kind: 'home' };
}

export function App() {
  const [route, setRoute] = useState<RouteView>(() => parseRoute(window.location.pathname));
  const [mobileTab, setMobileTab] = useState<MatchTab>('overview');
  const [desktopTab, setDesktopTab] = useState<DesktopCentreTab>('commentary');
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);

  const matchId = route.kind === 'match' ? route.matchId : 'demo';

  const [matchState, setMatchState] = useState<MatchState | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_STATE_KEY);
      return raw ? (JSON.parse(raw) as MatchState) : null;
    } catch {
      return null;
    }
  });
  const [allMatches, setAllMatches] = useState<MatchSummary[]>([]);
  const [balls, setBalls] = useState<BallEvent[]>(() => {
    try {
      const raw = localStorage.getItem(CACHE_BALLS_KEY);
      return raw ? (JSON.parse(raw) as BallEvent[]) : [];
    } catch {
      return [];
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [wsStatus, setWsStatus] = useState<'connected' | 'reconnecting' | 'offline'>(
    navigator.onLine ? 'reconnecting' : 'offline'
  );
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem(AUTH_USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  const lastSeqRef = useRef<number>(
    balls.length > 0 ? Math.max(...balls.map((b) => b.seq)) : 0
  );
  const notifEnabledRef = useRef(notificationsEnabled);
  notifEnabledRef.current = notificationsEnabled;

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const fetchMyPredictions = useCallback(
    async (authToken: string | null) => {
      if (!authToken) {
        setMyPredictions([]);
        return;
      }
      try {
        const res = await fetch(`/api/matches/${matchId}/predictions/me`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setMyPredictions(data.predictions || []);
        }
      } catch {
        // ignore offline
      }
    },
    [matchId]
  );

  const loadInitial = useCallback(async () => {
    try {
      const [matchesRes, stateRes, ballsRes, chatRes, lbRes, sumRes] = await Promise.all([
        fetch('/api/matches'),
        fetch(`/api/matches/${matchId}`),
        fetch(`/api/matches/${matchId}/balls?since=0`),
        fetch(`/api/matches/${matchId}/chat`),
        fetch(`/api/matches/${matchId}/leaderboard`),
        fetch(`/api/matches/${matchId}/summaries`),
      ]);

      if (matchesRes.ok) {
        const mData = (await matchesRes.json()) as { matches: MatchSummary[] };
        setAllMatches(mData.matches || []);
      }
      if (stateRes.ok) {
        const st = (await stateRes.json()) as MatchState;
        setMatchState(st);
        localStorage.setItem(CACHE_STATE_KEY, JSON.stringify(st));
      }
      if (ballsRes.ok) {
        const bData = (await ballsRes.json()) as { balls: BallEvent[] };
        const reversed = [...bData.balls].reverse().slice(0, 100);
        setBalls(reversed);
        localStorage.setItem(CACHE_BALLS_KEY, JSON.stringify(reversed));
        if (bData.balls.length > 0) {
          lastSeqRef.current = bData.balls[bData.balls.length - 1].seq;
        }
      }
      if (chatRes.ok) {
        const cData = await chatRes.json();
        setMessages(cData.messages || []);
      }
      if (lbRes.ok) {
        const lData = await lbRes.json();
        setLeaderboard(lData.leaderboard || []);
      }
      if (sumRes.ok) {
        const sData = await sumRes.json();
        setSummaries(sData.summaries || []);
      }
    } catch {
      setWsStatus('offline');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    setBalls([]);
    setMessages([]);
    setSummaries([]);
    lastSeqRef.current = 0;
    setLoading(true);
    void loadInitial();
    void fetchMyPredictions(token);
  }, [matchId, loadInitial, fetchMyPredictions, token]);

  // WebSocket with reconnect & seq replay
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByCleanup = false;
    let attempt = 0;

    function connect() {
      if (closedByCleanup) return;
      if (!navigator.onLine) {
        setWsStatus('offline');
        return;
      }
      setWsStatus('reconnecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?matchId=${matchId}&since=${lastSeqRef.current}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string);
          if (payload.type === 'ball') {
            const ball = payload as BallEvent;
            if (ball.seq > lastSeqRef.current) {
              lastSeqRef.current = ball.seq;
            }
            setBalls((prev) => {
              if (prev.some((b) => b.seq === ball.seq)) return prev;
              const next = [ball, ...prev].slice(0, 100);
              try {
                localStorage.setItem(CACHE_BALLS_KEY, JSON.stringify(next));
              } catch {
                // ignore quota
              }
              return next;
            });

            if (
              ball.isWicket &&
              notifEnabledRef.current &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              new Notification('WICKET! Krikbuzz Live', {
                body: `${ball.dismissedPlayer || ball.batsman} is ${ball.wicketType || 'out'}! (${ball.bowler})`,
              });
            }
          } else if (payload.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === payload.seq ? { ...b, commentary: payload.commentary } : b
              )
            );
          } else if (payload.type === 'scoreboard') {
            setMatchState(payload.state);
            try {
              localStorage.setItem(CACHE_STATE_KEY, JSON.stringify(payload.state));
            } catch {
              // ignore
            }
            if (token) void fetchMyPredictions(token);
          } else if (payload.type === 'chat') {
            const msg = payload.message as ChatMessage;
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-60)
            );
          } else if (payload.type === 'leaderboard') {
            setLeaderboard(payload.leaderboard || []);
          } else if (payload.type === 'innings_summary') {
            const sum = payload as InningsSummary;
            setSummaries((prev) => [
              ...prev.filter((s) => s.innings !== sum.innings),
              sum,
            ]);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setWsStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(5000, 600 * Math.pow(1.5, attempt++));
        reconnectTimer = window.setTimeout(connect, delay);
      };
    }

    connect();

    const handleOnline = () => connect();
    const handleOffline = () => setWsStatus('offline');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      closedByCleanup = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [matchId, token, fetchMyPredictions]);

  async function handleToggleNotifications() {
    if (!('Notification' in window)) return;
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    if (Notification.permission === 'granted') {
      setNotificationsEnabled(true);
    } else if (Notification.permission !== 'denied') {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') setNotificationsEnabled(true);
    }
  }

  function handleAuthSuccess(newToken: string, newUser: User) {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem(AUTH_TOKEN_KEY, newToken);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(newUser));
    void fetchMyPredictions(newToken);
    navigate(`/matches/${matchId}`);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setMyPredictions([]);
    setAdminDrawerOpen(false);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  }

  if (route.kind === 'login' || route.kind === 'signup') {
    return (
      <AuthScreen
        initialMode={route.kind}
        onSwitchMode={(m) => navigate(`/${m}`)}
        onBack={() => navigate(`/matches/${matchId}`)}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const navPage: NavPage =
    route.kind === 'home'
      ? 'home'
      : route.kind === 'matches'
        ? 'matches'
        : route.kind === 'leaderboard'
          ? 'leaderboard'
          : route.kind === 'profile'
            ? 'profile'
            : 'match';

  const mobileMatchTabs: Array<{ id: MatchTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'commentary', label: 'Commentary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'predictions', label: 'Predictions' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask AI' },
  ];

  const tabletLeftTabs: Array<{ id: 'overview' | 'commentary' | 'predictions' | 'scorecard'; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'commentary', label: 'Commentary' },
    { id: 'predictions', label: 'Predictions' },
    { id: 'scorecard', label: 'Scorecard' },
  ];

  const desktopCentreTabs: Array<{ id: DesktopCentreTab; label: string }> = [
    { id: 'commentary', label: 'Commentary' },
    { id: 'predictions', label: 'Predictions' },
    { id: 'scorecard', label: 'Scorecard' },
  ];

  const bottomNavItems: Array<{ id: NavPage; label: string; path: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', path: '/', icon: <Home className="h-4 w-4" /> },
    { id: 'matches', label: 'Matches', path: '/matches', icon: <Tv className="h-4 w-4" /> },
    { id: 'leaderboard', label: 'Leaderboard', path: '/leaderboard', icon: <Trophy className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', path: '/profile', icon: <UserIcon className="h-4 w-4" /> },
  ];

  const activeTabletTab =
    mobileTab === 'chat' || mobileTab === 'ask' ? 'overview' : mobileTab;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#101522] pb-20 lg:pb-8">
      <TopNavbar
        currentPage={navPage}
        wsStatus={wsStatus}
        user={user}
        notificationsEnabled={notificationsEnabled}
        onNavigate={navigate}
        onToggleNotifications={handleToggleNotifications}
        onOpenAdmin={() => setAdminDrawerOpen(true)}
        onLogout={handleLogout}
      />

      {wsStatus === 'offline' && (
        <div role="status" className="mx-auto mt-3 max-w-7xl px-4">
          <div className="rounded-2xl border border-[#FF5B65]/40 bg-[#FF5B65]/10 px-4 py-2 text-xs text-red-200">
            Offline — serving last cached scorecard. Missed balls will sync automatically when reconnected.
          </div>
        </div>
      )}

      {route.kind === 'home' && (
        <HomeView
          matches={allMatches}
          onSelectMatch={(id) => navigate(`/matches/${id}`)}
          onNavigate={navigate}
        />
      )}

      {route.kind === 'matches' && (
        <MatchesHub
          user={user}
          onSelectMatch={(id) => navigate(`/matches/${id}`)}
          onOpenAuth={() => navigate('/login')}
          onLogout={handleLogout}
          onOpenAdmin={() => setAdminDrawerOpen(true)}
        />
      )}

      {route.kind === 'leaderboard' && (
        <LeaderboardView leaderboard={leaderboard} user={user} />
      )}

      {route.kind === 'profile' && (
        <ProfileView
          user={user}
          myPredictions={myPredictions}
          leaderboard={leaderboard}
          onOpenAuth={() => navigate('/login')}
          onLogout={handleLogout}
        />
      )}

      {route.kind === 'match' && (
        <main className="mx-auto max-w-7xl px-4 py-4 space-y-5">
          {/* Cyan Scoreboard Hero + Desktop Over Chart */}
          <ScoreboardHero matchState={matchState} balls={balls} />

          {/* Desktop 3-Column Match Centre (>=1024px) */}
          <div className="hidden lg:grid lg:grid-cols-12 lg:gap-5 items-start">
            {/* Left Column: Players & Commentary Summary */}
            <aside className="lg:col-span-3 space-y-4">
              <PlayerStatsPanel matchState={matchState} summaries={summaries} />
            </aside>

            {/* Centre Column: Horizontal Pill Tabs + Ball-by-Ball / Predictions / Scorecard */}
            <section className="lg:col-span-5 space-y-4">
              <div className="flex flex-wrap gap-1.5 rounded-full border border-[#2B354B]/70 bg-[#171D2D] p-1">
                {desktopCentreTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDesktopTab(t.id)}
                    className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                      desktopTab === t.id
                        ? 'bg-[#B5F34D] text-[#101522]'
                        : 'text-[#A3ACBD] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {desktopTab === 'commentary' && (
                <FeedTab balls={balls} matchState={matchState} loading={loading} />
              )}
              {desktopTab === 'predictions' && (
                <PredictTab
                  matchState={matchState}
                  myPredictions={myPredictions}
                  leaderboard={leaderboard}
                  user={user}
                  token={token}
                  onOpenAuth={() => navigate('/login')}
                  onPredictionSubmitted={() => void fetchMyPredictions(token)}
                />
              )}
              {desktopTab === 'scorecard' && <ScorecardTab matchState={matchState} />}
            </section>

            {/* Right Column: Fan Chat + Ask the Match AI */}
            <aside className="lg:col-span-4 space-y-4">
              <ChatTab
                matchId={matchId}
                messages={messages}
                user={user}
                token={token}
                onOpenAuth={() => navigate('/login')}
              />
              <AskTab matchId={matchId} />
            </aside>
          </div>

          {/* Tablet Match Centre (768px - 1023px): 2-Column Layout */}
          <div className="hidden md:grid lg:hidden md:grid-cols-12 md:gap-4 items-start">
            <section className="md:col-span-7 space-y-4 min-w-0">
              <div className="flex gap-1.5 rounded-full border border-[#2B354B]/70 bg-[#171D2D] p-1">
                {tabletLeftTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMobileTab(t.id)}
                    className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                      activeTabletTab === t.id
                        ? 'bg-[#B5F34D] text-[#101522]'
                        : 'text-[#A3ACBD] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTabletTab === 'overview' && (
                <div className="space-y-4">
                  <PlayerStatsPanel matchState={matchState} summaries={summaries} />
                  <FeedTab balls={balls.slice(0, 8)} matchState={matchState} loading={loading} />
                </div>
              )}
              {activeTabletTab === 'commentary' && (
                <FeedTab balls={balls} matchState={matchState} loading={loading} />
              )}
              {activeTabletTab === 'predictions' && (
                <PredictTab
                  matchState={matchState}
                  myPredictions={myPredictions}
                  leaderboard={leaderboard}
                  user={user}
                  token={token}
                  onOpenAuth={() => navigate('/login')}
                  onPredictionSubmitted={() => void fetchMyPredictions(token)}
                />
              )}
              {activeTabletTab === 'scorecard' && <ScorecardTab matchState={matchState} />}
            </section>

            <aside className="md:col-span-5 space-y-4 min-w-0">
              <ChatTab
                matchId={matchId}
                messages={messages}
                user={user}
                token={token}
                onOpenAuth={() => navigate('/login')}
              />
              <AskTab matchId={matchId} />
            </aside>
          </div>

          {/* Mobile Match Centre (<768px) */}
          <div className="md:hidden space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {mobileMatchTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMobileTab(t.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                    mobileTab === t.id
                      ? 'bg-[#54D4E8] text-[#101522]'
                      : 'border border-[#2B354B] bg-[#171D2D] text-[#A3ACBD]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {mobileTab === 'overview' && (
              <div className="space-y-4">
                <PlayerStatsPanel matchState={matchState} summaries={summaries} />
                <FeedTab balls={balls.slice(0, 8)} matchState={matchState} loading={loading} />
              </div>
            )}
            {mobileTab === 'commentary' && (
              <FeedTab balls={balls} matchState={matchState} loading={loading} />
            )}
            {mobileTab === 'scorecard' && <ScorecardTab matchState={matchState} />}
            {mobileTab === 'predictions' && (
              <PredictTab
                matchState={matchState}
                myPredictions={myPredictions}
                leaderboard={leaderboard}
                user={user}
                token={token}
                onOpenAuth={() => navigate('/login')}
                onPredictionSubmitted={() => void fetchMyPredictions(token)}
              />
            )}
            {mobileTab === 'chat' && (
              <ChatTab
                matchId={matchId}
                messages={messages}
                user={user}
                token={token}
                onOpenAuth={() => navigate('/login')}
              />
            )}
            {mobileTab === 'ask' && <AskTab matchId={matchId} />}
          </div>
        </main>
      )}

      {/* Mobile & Tablet Bottom Navigation (<1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#2B354B] bg-[#101522]/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-4">
          {bottomNavItems.map((item) => {
            const active =
              navPage === item.id || (navPage === 'match' && item.id === 'matches');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
                  active ? 'text-[#B5F34D]' : 'text-[#A3ACBD]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AdminDrawer
        open={adminDrawerOpen}
        matchId={matchId}
        matchSource={matchState?.match.source || (matchId === 'demo' ? 'simulator' : 'sportmonks')}
        token={token}
        onClose={() => setAdminDrawerOpen(false)}
      />
    </div>
  );
}

export default App;
