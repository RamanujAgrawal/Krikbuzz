import React, { useEffect, useState } from 'react';
import { Pause, Play, Shield, X } from 'lucide-react';

interface AdminDrawerProps {
  open: boolean;
  matchId: string;
  token: string | null;
  onClose: () => void;
}

const OUTCOMES: Array<{ code: '0' | '1' | '2' | '4' | '6' | 'W' | 'Wd' | 'Nb'; label: string; style: string }> = [
  { code: '0', label: '0', style: 'border-[#1E293B] bg-[#0B0F19] text-slate-300' },
  { code: '1', label: '1', style: 'border-[#1E293B] bg-[#0B0F19] text-white' },
  { code: '2', label: '2', style: 'border-[#1E293B] bg-[#0B0F19] text-white' },
  { code: '4', label: '4', style: 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#3B82F6]' },
  { code: '6', label: '6', style: 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]' },
  { code: 'W', label: 'W', style: 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#EF4444]' },
  { code: 'Wd', label: 'Wd', style: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  { code: 'Nb', label: 'Nb', style: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
];

export const AdminDrawer: React.FC<AdminDrawerProps> = ({ open, matchId, token, onClose }) => {
  const [paused, setPaused] = useState(false);
  const [intervalMs, setIntervalMs] = useState(2500);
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
        setStatusMsg(data.paused ? 'Simulator paused' : 'Simulator resumed');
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Admin Simulation Controls">
      <div className="h-full w-full max-w-sm border-l border-[#1E293B] bg-[#131B2E] p-5 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="text-sm font-bold text-white">Admin Simulation Drawer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Simulator status */}
        <div className="mt-4 rounded-2xl border border-[#1E293B] bg-[#0B0F19] p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-300">Auto-Simulator</p>
              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                {paused ? 'Paused' : `Running · 1 ball / ${(intervalMs / 1000).toFixed(1)}s`}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={togglePause}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                paused
                  ? 'bg-[#10B981] text-[#0B0F19] hover:bg-emerald-400'
                  : 'border border-[#1E293B] bg-[#131B2E] text-white hover:border-[#F59E0B]'
              }`}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </div>

        {/* Manual Ball Injector */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Manual Ball Injector
          </h3>
          <p className="mt-1 text-[11px] text-slate-400">
            Trigger instant deliveries to test prediction locking, wickets, and reconnect replay.
          </p>

          <div className="mt-3 grid grid-cols-4 gap-2">
            {OUTCOMES.map((o) => (
              <button
                key={o.code}
                type="button"
                disabled={busy}
                onClick={() => void injectBall(o.code)}
                className={`h-12 rounded-xl border text-sm font-black transition hover:brightness-125 disabled:opacity-50 ${o.style}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {statusMsg && (
          <div role="status" className="mt-4 rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3 py-2 text-xs text-slate-300">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};
