import React, { useEffect, useState } from 'react';
import { Send, ShieldAlert } from 'lucide-react';
import type { ChatMessage, User } from '../types';

interface ChatTabProps {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  onOpenAuth: () => void;
}

export const ChatTab: React.FC<ChatTabProps> = ({
  matchId,
  messages,
  user,
  token,
  onOpenAuth,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [modToast, setModToast] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    if (cooldownSec > 0) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setModToast(null);
    setSending(true);
    try {
      const res = await fetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (res.status === 429) {
        setCooldownSec(5);
        return;
      }
      if (res.status === 422) {
        setModToast('Message blocked: please keep the chat respectful.');
        return;
      }
      if (!res.ok) {
        setModToast(data.error || 'Message could not be sent.');
        return;
      }
      setText('');
    } catch {
      setModToast('Network error sending message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-[#1E293B] bg-[#131B2E] overflow-hidden h-full">
      <div className="border-b border-[#1E293B] px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-white">Fan Chat</h2>
          <p className="text-[11px] text-slate-400">AI-moderated · 5 msgs / 10s</p>
        </div>
        {cooldownSec > 0 && (
          <span className="rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#F59E0B] tabular-nums">
            Wait {cooldownSec}s
          </span>
        )}
      </div>

      <div
        className="flex-1 space-y-2 overflow-y-auto p-3.5 max-h-[460px] min-h-[260px]"
        aria-live="polite"
        aria-label="Fan chat messages"
      >
        {messages.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No messages yet. Start cheering for your team!
          </p>
        ) : (
          messages.map((m) => {
            const isMe = user?.id === m.userId;
            const time = new Date(m.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  isMe
                    ? 'border border-[#10B981]/30 bg-[#10B981]/10'
                    : 'border border-[#1E293B] bg-[#0B0F19]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-semibold ${isMe ? 'text-[#10B981]' : 'text-slate-300'}`}>
                    {m.userName}
                  </span>
                  <span className="text-[10px] text-slate-500 tabular-nums">{time}</span>
                </div>
                <p className="mt-0.5 text-sm text-slate-100 break-words">{m.text}</p>
              </div>
            );
          })
        )}
      </div>

      {modToast && (
        <div
          role="alert"
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-300"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#EF4444]" />
          <span>{modToast}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="border-t border-[#1E293B] p-3 flex gap-2">
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something...' : 'Sign in to join fan chat'}
          className="flex-1 rounded-xl border border-[#1E293B] bg-[#0B0F19] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || cooldownSec > 0}
          aria-label="Send message"
          className="inline-flex items-center justify-center rounded-xl bg-[#10B981] px-3.5 py-2 text-[#0B0F19] hover:bg-emerald-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
