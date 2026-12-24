import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Radio, Sparkles, Trophy } from 'lucide-react';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { AuthModal } from './components/AuthModal';
import { FeedTab } from './components/FeedTab';
import { PredictTab } from './components/PredictTab';
import { ChatTab } from './components/ChatTab';
import { AskTab } from './components/AskTab';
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

const MATCH_ID = 'demo';
const CACHE_STATE_KEY = 'krikbuzz_cached_state';
const CACHE_BALLS_KEY = 'krikbuzz_cached_balls';
const AUTH_TOKEN_KEY = 'krikbuzz_token';
const AUTH_USER_KEY = 'krikbuzz_user';

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('feed');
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
  const [authModalOpen, setAuthModalOpen] = useState(false);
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
  const [simulating, setSimulating] = useState(false);

  const lastSeqRef = useRef<number>(
    balls.length > 0 ? Math.max(...balls.map((b) => b.seq)) : 0
  );
  const notifEnabledRef = useRef(notificationsEnabled);
  notifEnabledRef.current = notificationsEnabled;

  const fetchMyPredictions = useCallback(async (authToken: string | null) => {
    if (!authToken) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await fetch(`/api/matches/${MATCH_ID}/predictions/me`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMyPredictions(data.predictions || []);
      }
    } catch {
      // ignore offline
    }
  }, []);

  const loadInitial = useCallback(async () => {
    try {
      const [stateRes, ballsRes, chatRes, lbRes, sumRes] = await Promise.all([
        fetch(`/api/matches/${MATCH_ID}`),
        fetch(`/api/matches/${MATCH_ID}/balls?since=0`),
        fetch(`/api/matches/${MATCH_ID}/chat`),
        fetch(`/api/matches/${MATCH_ID}/leaderboard`),
        fetch(`/api/matches/${MATCH_ID}/summaries`),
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
  }, []);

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
      const url = `${proto}//${window.location.host}/ws?matchId=${MATCH_ID}&since=${lastSeqRef.current}`;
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
                // ignore storage quota
              }
              return next;
            });

            if (ball.isWicket && notifEnabledRef.current && 'Notification' in window && Notification.permission === 'granted') {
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
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-60)));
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
  }, [token, fetchMyPredictions]);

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
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setMyPredictions([]);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  }

  async function handleSimulateBall() {
    if (!token) return;
    setSimulating(true);
    try {
      await fetch(`/api/matches/${MATCH_ID}/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } finally {
      setSimulating(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'feed', label: 'Live Feed', icon: <Radio className="h-4 w-4" /> },
    { id: 'predict', label: 'Predict', icon: <Trophy className="h-4 w-4" /> },
    { id: 'chat', label: 'Fan Chat', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'ask', label: 'Ask Match', icon: <Sparkles className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-pitch-950 pb-20 sm:pb-8">
      <ScoreboardHeader
        matchState={matchState}
        recentBalls={balls}
        wsStatus={wsStatus}
        user={user}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={handleToggleNotifications}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        onSimulateBall={handleSimulateBall}
        simulating={simulating}
      />

      {wsStatus === 'offline' && (
        <div
          role="status"
          className="mx-auto mt-3 max-w-5xl px-3 sm:px-6"
        >
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            You are offline — showing the last cached scorecard. Missed balls will sync automatically when you reconnect.
          </div>
        </div>
      )}

      {/* Desktop / Tablet Tab Bar */}
      <nav aria-label="Match sections" className="mx-auto mt-4 hidden max-w-5xl px-6 sm:block">
        <div className="inline-flex gap-1 rounded-2xl border border-pitch-700 bg-pitch-900 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                activeTab === t.id
                  ? 'bg-emerald-500 text-pitch-950 font-semibold'
                  : 'text-slate-300 hover:bg-pitch-800 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Content */}
      <main className="mx-auto mt-4 max-w-5xl px-3 sm:px-6">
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
            onOpenAuth={() => setAuthModalOpen(true)}
            onPredictionSubmitted={() => void fetchMyPredictions(token)}
          />
        )}
        {activeTab === 'chat' && (
          <ChatTab
            matchId={MATCH_ID}
            messages={messages}
            user={user}
            token={token}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {activeTab === 'ask' && <AskTab matchId={MATCH_ID} />}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-pitch-700 bg-pitch-900/95 backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                activeTab === t.id ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default App;
