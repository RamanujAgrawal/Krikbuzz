import React, { useState } from 'react';
import { Mic, MicOff, Send, Sparkles } from 'lucide-react';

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
  'Best bowler?',
  'Last over summary',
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
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#10B981]" />
          <h2 className="text-base font-bold text-white">Ask the Match</h2>
        </div>

        {/* Quick-Prompt Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void submitQuestion(s)}
              className="rounded-full border border-[#1E293B] bg-[#0B0F19] px-3 py-1 text-xs text-slate-300 transition hover:border-[#10B981]/60 hover:text-white"
            >
              {s}
            </button>
          ))}
        </div>

        {/* Input with circular mic button inside right */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="mt-3 flex gap-2"
        >
          <div className="relative flex-1">
            <label htmlFor="ask-input" className="sr-only">
              Ask a question about the match
            </label>
            <input
              id="ask-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask e.g. Top scorer?"
              className="h-11 w-full rounded-xl border border-[#1E293B] bg-[#0B0F19] pl-3.5 pr-11 text-sm text-white placeholder-slate-500 focus:border-[#10B981] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleVoiceInput}
              aria-label="Voice ask the match"
              title="Voice Ask the Match"
              className={`absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full transition ${
                listening
                  ? 'bg-[#EF4444] text-white animate-pulse'
                  : 'bg-[#1E293B] text-slate-300 hover:text-white'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={loading}
            aria-label="Ask question"
            className="flex h-11 items-center justify-center rounded-xl bg-[#10B981] px-4 text-[#0B0F19] hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
      </section>

      <div className="space-y-3" aria-live="polite">
        {loading && (
          <div className="h-20 animate-pulse rounded-2xl border border-[#1E293B] bg-[#131B2E]" />
        )}
        {history.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4"
          >
            <p className="text-xs font-semibold text-[#10B981]">Q: {item.question}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{item.answer}</p>
            <p className="mt-2 text-[11px] text-slate-500">
              {item.isRefusal ? 'Not found in match ball log' : 'Grounded in match ball data'}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
};
