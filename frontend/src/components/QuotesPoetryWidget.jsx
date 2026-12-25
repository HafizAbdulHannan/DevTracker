import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Quote, RefreshCw, Square, Volume2 } from 'lucide-react';
import { QUOTES_AND_POETRY } from '../data/quotesPoetry.js';
import { fetchRandomQuote } from '../services/api.js';
import { speakText, stopSpeaking } from '../utils/speech.js';

function pickLocalFallback(seenIds) {
  const fresh = QUOTES_AND_POETRY.filter((q) => !seenIds.includes(q.id));
  const pool = fresh.length > 0 ? fresh : QUOTES_AND_POETRY;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function QuotesPoetryWidget({ isAuthenticated = true }) {
  const [current, setCurrent] = useState(() => pickLocalFallback([]));
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const seenIdsRef = useRef(current?.id ? [current.id] : []);
  const speakingRef = useRef(false);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  const loadRandom = useCallback(async () => {
    if (speakingRef.current) {
      stopSpeaking();
      setSpeaking(false);
    }
    setLoading(true);
    try {
      const next = await fetchRandomQuote(seenIdsRef.current);
      if (next && (next.text || next.urdu)) {
        setCurrent(next);
        seenIdsRef.current = [...seenIdsRef.current.slice(-24), next.id];
      }
    } catch {
      const fallback = pickLocalFallback(seenIdsRef.current);
      setCurrent(fallback);
      seenIdsRef.current = [...seenIdsRef.current.slice(-24), fallback.id];
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch a fresh random quote/poetry once user is authenticated
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    void loadRandom();
    return () => {
      stopSpeaking();
    };
  }, [isAuthenticated, loadRandom]);

  // Gently rotate to a new random quote/poetry every 30 seconds while not speaking
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const id = window.setInterval(() => {
      if (!speakingRef.current) {
        void loadRandom();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [isAuthenticated, loadRandom]);

  const handleCopy = async () => {
    const parts = [current.urdu, current.roman, current.text, `— ${current.author}`].filter(
      Boolean
    );
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleListen = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const spokenLine =
      current.kind === 'poetry' && current.roman
        ? `${current.roman}. ${current.text || ''}`
        : `${current.text}${current.author ? `. By ${current.author}` : ''}`;

    const payload = current.urdu
      ? { ur: current.urdu, text: spokenLine }
      : spokenLine;

    setSpeaking(true);
    speakText(payload, {
      mode: 'wisdom',
      language: current.urdu ? 'ur' : 'en',
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="rounded-2xl card-clean overflow-hidden bg-gradient-to-br from-white via-white to-blue-50/40">
      {/* Minimal Header — No filter options, no category bar, no counts */}
      <div className="px-4 py-3 border-b border-slate-100/90 flex items-center justify-between gap-2 bg-white/80">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shrink-0">
            <Quote className="h-3.5 w-3.5" />
          </span>
          <h2 className="font-display text-sm font-bold text-slate-900 leading-tight truncate">
            Quotes &amp; Poetry
          </h2>
        </div>

        <span className="rounded-full bg-blue-50 border border-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700 shrink-0">
          {current.kind === 'poetry' ? 'Poetry' : 'Quote'}
        </span>
      </div>

      {/* Pure Quote / Poetry Body */}
      <div
        className={`p-4 space-y-3 transition-opacity duration-200 ${
          loading ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <div className="space-y-2 min-h-[86px] flex flex-col justify-center">
          {current.urdu ? (
            <p
              dir="rtl"
              className="text-right text-base sm:text-[17px] leading-loose font-medium text-slate-900 whitespace-pre-line"
              style={{ fontFamily: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', serif" }}
            >
              {current.urdu}
            </p>
          ) : null}

          {current.kind === 'poetry' && current.roman ? (
            <p className="text-xs sm:text-[13px] italic font-medium text-slate-700 whitespace-pre-line leading-relaxed border-l-2 border-blue-300 pl-2.5">
              {current.roman}
            </p>
          ) : null}

          {current.kind === 'quote' ? (
            <>
              <p className="font-display text-sm sm:text-[15px] font-semibold text-slate-900 leading-relaxed">
                &ldquo;{current.text}&rdquo;
              </p>
              {current.roman ? (
                <p className="text-[11px] italic text-slate-500 leading-snug">{current.roman}</p>
              ) : null}
            </>
          ) : current.text ? (
            <p className="text-[11px] text-slate-500 leading-snug">{current.text}</p>
          ) : null}
        </div>

        {/* Minimal Footer: Author + Listen / Copy / New Random (No prev/next, no total count) */}
        <div className="pt-2 border-t border-slate-100/90 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-blue-700 truncate">— {current.author}</p>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleListen}
              title={speaking ? 'Stop reading' : 'Read aloud'}
              aria-label={speaking ? 'Stop reading quote' : 'Read quote aloud'}
              className={`rounded-lg p-1.5 cursor-pointer transition-colors ${
                speaking
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 hover:bg-blue-50 hover:text-blue-600'
              }`}
            >
              {speaking ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              title="Copy"
              aria-label="Copy quote"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-colors"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadRandom()}
              title="New random quote or poetry"
              aria-label="Load new random quote or poetry"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
