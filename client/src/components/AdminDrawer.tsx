import React, { useEffect, useState } from 'react';
import { Pause, Play, RefreshCw, Shield, X } from 'lucide-react';

interface AdminDrawerProps {
  open: boolean;
  matchId: string;
  matchSource: 'simulator' | 'apish';
  token: string | null;
  onClose: () => void;
}

interface ProviderStatus {
  provider: string;
  configured: boolean;
  status: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  matchesSynced: number;
  ballsIngested: number;
  requestsUsed: number;
  intervalMs: number;
}

const OUTCOMES: Array<{ code: '0' | '1' | '2' | '4' | '6' | 'W' | 'Wd' | 'Nb'; label: string; style: string }> = [
  { code: '0', label: '0', style: 'border-[#2B354B] bg-[#101522] text-slate-300' },
  { code: '1', label: '1', style: 'border-[#2B354B] bg-[#101522] text-white' },
  { code: '2', label: '2', style: 'border-[#2B354B] bg-[#101522] text-white' },
  { code: '4', label: '4', style: 'border-[#54D4E8]/50 bg-[#54D4E8]/15 text-[#54D4E8]' },
  { code: '6', label: '6', style: 'border-[#B5F34D]/50 bg-[#B5F34D]/15 text-[#B5F34D]' },
  { code: 'W', label: 'W', style: 'border-[#FF5B65]/50 bg-[#FF5B65]/15 text-[#FF5B65]' },
  { code: 'Wd', label: 'Wd', style: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  { code: 'Nb', label: 'Nb', style: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
];

export const AdminDrawer: React.FC<AdminDrawerProps> = ({
  open,
  matchId,
  matchSource,
  token,
  onClose,
}) => {
  const [paused, setPaused] = useState(false);
  const [intervalMs, setIntervalMs] = useState(2500);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !token) return;
    fetch(`/api/matches/${matchId}/simulator`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setPaused(Boolean(data.paused));
          setIntervalMs(Number(data.intervalMs || 2500));
        }
      })
      .catch(() => {});

    fetch('/api/admin/provider-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setProviderStatus(data);
      })
      .catch(() => {});
  }, [open, matchId, token]);

  if (!open) return null;

  async function togglePause() {
    if (!token) return;
    setBusy(true);
    try {
      const action = paused ? 'resume' : 'pause';
      const res = await fetch(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        setPaused(Boolean(data.paused));
        setStatusMsg(data.paused ? 'Demo simulator paused' : 'Demo simulator resumed');
      }
    } finally {
      setBusy(false);
    }
  }

  async function injectBall(outcome: '0' | '1' | '2' | '4' | '6' | 'W' | 'Wd' | 'Nb') {
    if (!token) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ outcome }),
      });
      if (res.ok) {
        const data = await res.json();
        setStatusMsg(`Injected ${outcome} (seq #${data.ball?.seq})`);
      } else {
        const err = await res.json();
        setStatusMsg(err.error || 'Failed to inject ball');
      }
    } finally {
      setBusy(false);
    }
  }

  async function triggerProviderSync() {
    if (!token) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/provider-sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as ProviderStatus;
        setProviderStatus(data);
        setStatusMsg(
          data.configured
            ? `Synced ${data.matchesSynced} matches (${data.ballsIngested} total balls)`
            : 'CRICKET_API_KEY is not configured'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  const isSimulatorMatch = matchSource === 'simulator';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Simulation & Provider Controls"
    >
      <div className="h-full w-full max-w-sm border-l border-[#2B354B] bg-[#171D2D] p-5 shadow-2xl flex flex-col overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#2B354B] pb-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="text-sm font-bold text-[#F5F7FA]">Admin Dashboard</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin drawer"
            className="rounded-lg p-1.5 text-[#A3ACBD] hover:bg-[#20283A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* API.SH Provider Sync Status */}
        <div className="mt-4 rounded-2xl border border-[#2B354B] bg-[#101522] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#F5F7FA]">API.SH (Cricbuzz)</p>
              <p className="text-[11px] text-[#A3ACBD]">
                Status:{' '}
                <strong
                  className={
                    providerStatus?.status === 'ok'
                      ? 'text-[#B5F34D]'
                      : providerStatus?.status === 'error'
                        ? 'text-[#FF5B65]'
                        : 'text-[#54D4E8]'
                  }
                >
                  {providerStatus?.status || 'loading...'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={triggerProviderSync}
              className="inline-flex items-center gap-1 rounded-full bg-[#20283A] px-3 py-1.5 text-[11px] font-semibold text-[#F5F7FA] hover:border-[#54D4E8] disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" />
              Sync Now
            </button>
          </div>
          {providerStatus && (
            <div className="text-[11px] text-[#A3ACBD] space-y-0.5 tabular-nums">
              <p>Matches synced: {providerStatus.matchesSynced}</p>
              <p>Balls ingested: {providerStatus.ballsIngested}</p>
              <p>API requests used: {providerStatus.requestsUsed}</p>
              {providerStatus.lastSyncedAt && (
                <p>Last sync: {new Date(providerStatus.lastSyncedAt).toLocaleTimeString()}</p>
              )}
              {providerStatus.lastError && (
                <p className="text-[#FF5B65]">Error: {providerStatus.lastError}</p>
              )}
            </div>
          )}
        </div>

        {/* Demo Simulator Controls (Demo Match Only) */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#A3ACBD]">
            Demo Simulator Controls
          </h3>
          {!isSimulatorMatch ? (
            <div className="mt-2 rounded-2xl border border-[#2B354B] bg-[#101522] p-3.5 text-xs text-[#A3ACBD]">
              Manual simulation is disabled for real matches (`{matchId}`). Switch to `demo` to use simulator controls.
            </div>
          ) : (
            <>
              <div className="mt-2 rounded-2xl border border-[#2B354B] bg-[#101522] p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#F5F7FA]">Auto-Simulator</p>
                  <p className="mt-0.5 text-[11px] text-[#A3ACBD] tabular-nums">
                    {paused ? 'Paused' : `Running · 1 ball / ${(intervalMs / 1000).toFixed(1)}s`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={togglePause}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    paused
                      ? 'bg-[#B5F34D] text-[#101522]'
                      : 'border border-[#2B354B] bg-[#20283A] text-white'
                  }`}
                >
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {paused ? 'Resume' : 'Pause'}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2">
                {OUTCOMES.map((o) => (
                  <button
                    key={o.code}
                    type="button"
                    disabled={busy}
                    onClick={() => void injectBall(o.code)}
                    className={`h-11 rounded-xl border text-sm font-black transition hover:brightness-125 disabled:opacity-50 ${o.style}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {statusMsg && (
          <div role="status" className="mt-4 rounded-xl border border-[#2B354B] bg-[#101522] px-3 py-2 text-xs text-[#F5F7FA]">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};
