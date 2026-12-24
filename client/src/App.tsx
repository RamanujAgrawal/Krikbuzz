import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Radio, Sparkles, Trophy } from 'lucide-react';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { AuthScreen } from './components/AuthScreen';
import { MatchesHub } from './components/MatchesHub';
import { FeedTab } from './components/FeedTab';
import { PredictTab } from './components/PredictTab';
import { ChatTab } from './components/ChatTab';
import { AskTab } from './components/AskTab';
import { AdminDrawer } from './components/AdminDrawer';
import type {
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchState,
  PredictionRecord,
  User,
} from './types';

type Tab = 'feed' | 'predict' | 'chat' | 'ask';
type RouteView =
  | { kind: 'matches' }
  | { kind: 'match'; matchId: string }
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
  const matchPrefix = pathname.match(/^\/matches\/([^/]+)$/);
  if (matchPrefix) return { kind: 'match', matchId: matchPrefix[1] };
  return { kind: 'match', matchId: 'demo' };
}

export function App() {
  const [route, setRoute] = useState<RouteView>(() => parseRoute(window.location.pathname));
  const [activeTab, setActiveTab] = useState<Tab>('feed');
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
  const [balls, setBalls] = useState<BallEvent[]>(() => {
    try {
      const raw = localStorage.getItem(CACHE_BALLS_KEY);
      return raw ? (JSON.parse(raw) as BallEvent[]) : [];
    } catch {
      return null || [];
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
      const [stateRes, ballsRes, chatRes, lbRes, sumRes] = await Promise.all([
        fetch(`/api/matches/${matchId}`),
        fetch(`/api/matches/${matchId}/balls?since=0`),
        fetch(`/api/matches/${matchId}/chat`),
        fetch(`/api/matches/${matchId}/leaderboard`),
        fetch(`/api/matches/${matchId}/summaries`),
      ]);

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
    void loadInitial();
    void fetchMyPredictions(token);
  }, [loadInitial, fetchMyPredictions, token]);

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

  if (route.kind === 'matches') {
    return (
      <>
        <MatchesHub
          user={user}
          onSelectMatch={(id) => navigate(`/matches/${id}`)}
          onOpenAuth={() => navigate('/login')}
          onLogout={handleLogout}
          onOpenAdmin={() => setAdminDrawerOpen(true)}
        />
        <AdminDrawer
          open={adminDrawerOpen}
          matchId="demo"
          token={token}
          onClose={() => setAdminDrawerOpen(false)}
        />
      </>
    );
  }

  const mobileTabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'feed', label: 'Live', icon: <Radio className="h-4 w-4" /> },
    { id: 'predict', label: 'Predict', icon: <Trophy className="h-4 w-4" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'ask', label: 'Ask', icon: <Sparkles className="h-4 w-4" /> },
  ];

  const desktopMainTabs: Array<{ id: Exclude<Tab, 'chat'>; label: string; icon: React.ReactNode }> = [
    { id: 'feed', label: 'Live Feed', icon: <Radio className="h-4 w-4" /> },
    { id: 'predict', label: 'Predict & Leaderboard', icon: <Trophy className="h-4 w-4" /> },
    { id: 'ask', label: 'Ask the Match', icon: <Sparkles className="h-4 w-4" /> },
  ];

  const desktopActiveTab = activeTab === 'chat' ? 'feed' : activeTab;

  return (
    <div className="min-h-screen bg-[#0B0F19] pb-20 lg:pb-8">
      <ScoreboardHeader
        matchState={matchState}
        recentBalls={balls}
        wsStatus={wsStatus}
        user={user}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={handleToggleNotifications}
        onBackToMatches={() => navigate('/matches')}
        onOpenAuth={() => navigate('/login')}
        onLogout={handleLogout}
        onOpenAdmin={() => setAdminDrawerOpen(true)}
      />

      {wsStatus === 'offline' && (
        <div role="status" className="mx-auto mt-3 max-w-6xl px-3 sm:px-6">
          <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2 text-xs text-red-200">
            Offline — serving last cached scorecard. Missed deliveries will replay automatically on reconnect.
          </div>
        </div>
      )}

      {/* Desktop (>=1024px): 2-column split (65% main tab content, 35% pinned Fan Chat) */}
      <main className="mx-auto mt-4 max-w-6xl px-3 sm:px-6">
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-5">
          <div className="lg:col-span-8 space-y-4">
            <nav aria-label="Match sections" className="inline-flex gap-1 rounded-2xl border border-[#1E293B] bg-[#131B2E] p-1">
              {desktopMainTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    desktopActiveTab === t.id
                      ? 'bg-[#10B981] text-[#0B0F19]'
                      : 'text-slate-300 hover:bg-[#1E293B] hover:text-white'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </nav>

            {desktopActiveTab === 'feed' && (
              <FeedTab
                balls={balls}
                matchState={matchState}
                summaries={summaries}
                loading={loading}
              />
            )}
            {desktopActiveTab === 'predict' && (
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
            {desktopActiveTab === 'ask' && <AskTab matchId={matchId} />}
          </div>

          <aside className="lg:col-span-4 lg:sticky lg:top-40 lg:h-[calc(100vh-11rem)]">
            <ChatTab
              matchId={matchId}
              messages={messages}
              user={user}
              token={token}
              onOpenAuth={() => navigate('/login')}
            />
          </aside>
        </div>

        {/* Mobile / Tablet (<1024px): Single active tab */}
        <div className="lg:hidden">
          {activeTab === 'feed' && (
            <FeedTab
              balls={balls}
              matchState={matchState}
              summaries={summaries}
              loading={loading}
            />
          )}
          {activeTab === 'predict' && (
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
          {activeTab === 'chat' && (
            <ChatTab
              matchId={matchId}
              messages={messages}
              user={user}
              token={token}
              onOpenAuth={() => navigate('/login')}
            />
          )}
          {activeTab === 'ask' && <AskTab matchId={matchId} />}
        </div>
      </main>

      {/* Mobile / Tablet Sticky Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#1E293B] bg-[#0B0F19]/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-4">
          {mobileTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
                activeTab === t.id ? 'text-[#10B981]' : 'text-slate-400'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <AdminDrawer
        open={adminDrawerOpen}
        matchId={matchId}
        token={token}
        onClose={() => setAdminDrawerOpen(false)}
      />
    </div>
  );
}

export default App;
