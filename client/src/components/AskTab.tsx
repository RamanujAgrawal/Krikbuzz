import React, { useState } from 'react';
import { Mic, MicOff, Send, Sparkles } from 'lucide-react';

interface AskTabProps {
  matchId: string;
}

interface QAItem {
  id: number;
  question: string;
  answer: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current score and run rate?',
  'Who is the leading wicket-taker?',
  'How many fours and sixes so far?',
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
      setHistory((prev) => [{ id: Date.now(), question: trimmed, answer: data.answer }, ...prev]);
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
      <section className="rounded-2xl border border-pitch-700 bg-pitch-900 p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-bold text-white">Ask the Match</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Grounded strictly in verified ball-by-ball data — never invents stats.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="mt-3 flex gap-2"
        >
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. Who is the top scorer?"
            className="flex-1 rounded-xl border border-pitch-700 bg-pitch-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Voice ask the match"
            title="Voice Ask the Match"
            className={`rounded-xl border px-3 py-2 transition ${
              listening
                ? 'border-rose-500 bg-rose-500/20 text-rose-300 animate-pulse'
                : 'border-pitch-700 bg-pitch-800 text-slate-300 hover:text-white'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={loading}
            aria-label="Ask question"
            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-pitch-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void submitQuestion(s)}
              className="rounded-full border border-pitch-700 bg-pitch-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/50 hover:text-white"
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      <div className="space-y-3" aria-live="polite">
        {loading && (
          <div className="h-20 animate-pulse rounded-2xl border border-pitch-800 bg-pitch-900" />
        )}
        {history.map((item) => (
          <article key={item.id} className="rounded-2xl border border-pitch-700 bg-pitch-900 p-4">
            <p className="text-xs font-semibold text-emerald-400">Q: {item.question}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{item.answer}</p>
          </article>
        ))}
      </div>
    </div>
  );
};
