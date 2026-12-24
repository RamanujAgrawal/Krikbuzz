import React, { useState } from 'react';
import { Bot, Mic, MicOff, Send } from 'lucide-react';

interface AskTabProps {
  matchId: string;
}

interface QAItem {
  id: number;
  question: string;
  answer: string;
  isRefusal: boolean;
}

const QUICK_PROMPTS = [
  'Top scorer?',
  'Run rate?',
  'How many wickets?',
  'Total sixes?',
];

export const AskTab: React.FC<AskTabProps> = ({ matchId }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState<QAItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function submitQuestion(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not answer right now.');
        return;
      }
      const answerText = String(data.answer || '');
      const isRefusal = /can't answer|not available|does not contain|no balls have been bowled/i.test(
        answerText
      );
      setHistory((prev) => [
        { id: Date.now(), question: trimmed, answer: answerText, isRefusal },
        ...prev,
      ]);
      setQuestion('');
    } catch {
      setError('Network error asking match AI.');
    } finally {
      setLoading(false);
    }
  }

  function handleVoiceInput() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    setError(null);
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError('Voice recognition failed. Please type your question.');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  }

  return (
    <div className="rounded-[20px] border border-[#2B354B]/70 bg-[#171D2D] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#B5F34D]/15 text-[#B5F34D]">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#F5F7FA]">Krikbuzz AI</h2>
            <p className="text-[11px] text-[#A3ACBD]">Match-aware assistant</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B5F34D]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#B5F34D]" />
          Connected
        </span>
      </div>

      {/* Quick-Prompt Chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void submitQuestion(s)}
            className="rounded-full border border-[#2B354B] bg-[#20283A] px-3 py-1 text-[11px] font-medium text-[#F5F7FA] transition hover:border-[#54D4E8]"
          >
            {s}
          </button>
        ))}
      </div>

      {/* History */}
      <div className="space-y-2.5 max-h-[260px] overflow-y-auto" aria-live="polite">
        {loading && <div className="h-16 animate-pulse rounded-2xl bg-[#20283A]" />}
        {history.map((item) => (
          <article key={item.id} className="space-y-1.5">
            <div className="ml-auto max-w-[85%] rounded-2xl bg-[#54D4E8]/15 px-3 py-2 text-xs text-[#F5F7FA]">
              {item.question}
            </div>
            <div className="rounded-2xl bg-[#20283A] p-3 text-xs leading-relaxed text-[#F5F7FA]">
              <p>{item.answer}</p>
              <p className="mt-1.5 text-[10px] text-[#B5F34D]">
                {item.isRefusal ? 'Not in stored match log' : '✓ Based on live match data'}
              </p>
            </div>
          </article>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#FF5B65]/40 bg-[#FF5B65]/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <label htmlFor="ask-input" className="sr-only">
            Ask anything about the match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything..."
            className="h-10 w-full rounded-full border border-[#2B354B] bg-[#101522] pl-4 pr-10 text-xs text-[#F5F7FA] placeholder-[#A3ACBD] focus:border-[#54D4E8] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Voice ask the match"
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full transition ${
              listening ? 'bg-[#FF5B65] text-white animate-pulse' : 'bg-[#20283A] text-[#A3ACBD] hover:text-white'
            }`}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
        </div>
        <button
          type="submit"
          disabled={loading}
          aria-label="Ask question"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#B5F34D] text-[#101522] hover:brightness-110 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
