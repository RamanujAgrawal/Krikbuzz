import React, { useState } from 'react';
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
  const [error, setError] = useState<string | null>(null);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setError(null);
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
      if (!res.ok) {
        setError(data.error || 'Message could not be sent');
        return;
      }
      setText('');
    } catch {
      setError('Network error sending message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-pitch-700 bg-pitch-900 overflow-hidden">
      <div className="border-b border-pitch-800 px-4 py-3">
        <h2 className="text-sm font-bold text-white">Live Fan Chat</h2>
        <p className="text-[11px] text-slate-400">
          AI-moderated • Rate limit: 5 messages / 10s
        </p>
      </div>

      <div
        className="flex-1 space-y-2.5 overflow-y-auto p-4 max-h-[420px] min-h-[260px]"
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
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-0.5 text-[11px] font-medium text-slate-400">
                  {m.userName}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${
                    isMe
                      ? 'bg-emerald-500 text-pitch-950 font-medium'
                      : 'bg-pitch-800 text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-4 mb-2 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="border-t border-pitch-800 p-3 flex gap-2">
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something about the match...' : 'Sign in to join fan chat'}
          className="flex-1 rounded-xl border border-pitch-700 bg-pitch-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send message"
          className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-3.5 py-2 text-pitch-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
