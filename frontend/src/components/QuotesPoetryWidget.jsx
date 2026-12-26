import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Quote, RefreshCw, Square, Volume2 } from 'lucide-react';
import { QUOTES_AND_POETRY } from '../data/quotesPoetry.js';
import { fetchDailyQuote, fetchRandomQuote } from '../services/api.js';
import { formatLocalDateISO } from '../utils/reminders.js';
import { speakText, stopSpeaking } from '../utils/speech.js';

const DAILY_QUOTE_STORAGE_KEY = 'devtracker_daily_quote_v1';

function hashDateStr(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickLocalDailyFallback(dateISO) {
  const idx = hashDateStr(dateISO) % QUOTES_AND_POETRY.length;
  return QUOTES_AND_POETRY[idx];
}

function pickLocalRandomFallback(seenIds) {
  const fresh = QUOTES_AND_POETRY.filter((q) => !seenIds.includes(q.id));
  const pool = fresh.length > 0 ? fresh : QUOTES_AND_POETRY;
  return pool[Math.floor(Math.random() * pool.length)];
}

function readCachedDailyQuote(todayISO) {
  try {
    const raw = window.localStorage.getItem(DAILY_QUOTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.date === todayISO && parsed?.item && (parsed.item.text || parsed.item.urdu)) {
      return parsed.item;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveCachedDailyQuote(dateISO, item) {
  try {
    window.localStorage.setItem(
      DAILY_QUOTE_STORAGE_KEY,
      JSON.stringify({ date: dateISO, item })
    );
  } catch {
    // ignore storage errors
  }
}

export function QuotesPoetryWidget({ isAuthenticated = true }) {
  const [activeDate, setActiveDate] = useState(() => formatLocalDateISO());
  const [current, setCurrent] = useState(() => {
    const today = formatLocalDateISO();
    return readCachedDailyQuote(today) || pickLocalDailyFallback(today);
  });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const seenIdsRef = useRef(current?.id ? [current.id] : []);
  const speakingRef = useRef(false);
  const activeDateRef = useRef(activeDate);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    activeDateRef.current = activeDate;
  }, [activeDate]);

  const loadForDay = useCallback(async (dateISO) => {
    const cached = readCachedDailyQuote(dateISO);
    if (cached) {
      setCurrent(cached);
      if (cached.id && !seenIdsRef.current.includes(cached.id)) {
        seenIdsRef.current = [...seenIdsRef.current.slice(-24), cached.id];
      }
      return;
    }

    setLoading(true);
    try {
      const next = await fetchDailyQuote(dateISO);
      if (next && (next.text || next.urdu)) {
        setCurrent(next);
        saveCachedDailyQuote(dateISO, next);
        seenIdsRef.current = [...seenIdsRef.current.slice(-24), next.id];
      }
    } catch {
      const fallback = pickLocalDailyFallback(dateISO);
      setCurrent(fallback);
      saveCachedDailyQuote(dateISO, fallback);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleManualRefresh = useCallback(async () => {
    if (speakingRef.current) {
      stopSpeaking();
      setSpeaking(false);
    }
    const today = formatLocalDateISO();
    setLoading(true);
    try {
      const next = await fetchRandomQuote(seenIdsRef.current);
      if (next && (next.text || next.urdu)) {
        setCurrent(next);
        saveCachedDailyQuote(today, next);
        seenIdsRef.current = [...seenIdsRef.current.slice(-24), next.id];
      }
    } catch {
      const fallback = pickLocalRandomFallback(seenIdsRef.current);
      setCurrent(fallback);
      saveCachedDailyQuote(today, fallback);
      seenIdsRef.current = [...seenIdsRef.current.slice(-24), fallback.id];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const today = formatLocalDateISO();
    setActiveDate(today);
    void loadForDay(today);
    return () => {
      stopSpeaking();
    };
  }, [isAuthenticated, loadForDay]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const checkDayRollover = () => {
      const nowISO = formatLocalDateISO();
      if (nowISO !== activeDateRef.current) {
        activeDateRef.current = nowISO;
        setActiveDate(nowISO);
        void loadForDay(nowISO);
      }
    };
    const id = window.setInterval(checkDayRollover, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkDayRollover();
    };
    window.addEventListener('focus', checkDayRollover);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', checkDayRollover);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, loadForDay]);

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

    const payload = current.urdu ? { ur: current.urdu, text: spokenLine } : spokenLine;

    setSpeaking(true);
    speakText(payload, {
      mode: 'wisdom',
      language: current.urdu ? 'ur' : 'en',
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="rounded-2xl card-clean p-4 sm:p-5 space-y-3.5 sm:space-y-4">
      {/* Clean Header — Zero filler badges */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Quote className="h-4 w-4 text-blue-600 shrink-0" />
          <h2 className="font-display text-base font-bold text-slate-900 leading-tight truncate">
            Quotes &amp; Poetry
          </h2>
        </div>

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
            title={copied ? 'Copied' : 'Copy'}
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
            onClick={() => void handleManualRefresh()}
            title="Load a new quote or poetry"
            aria-label="Refresh quote or poetry"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quote / Poetry Body (Bigger display, clean upright typography, skeleton on load) */}
      {loading ? (
        <div className="space-y-2.5 min-h-[96px] flex flex-col justify-center" aria-label="Loading quote">
          <div className="h-4 w-full rounded dt-skeleton" />
          <div className="h-4 w-5/6 rounded dt-skeleton" />
          <div className="h-3 w-32 rounded dt-skeleton mt-2" />
        </div>
      ) : (
        <div key={current.id || current.text} className="space-y-3 min-h-[96px] flex flex-col justify-center dt-reveal">
          {current.urdu ? (
            <p
              dir="rtl"
              className="text-right text-base sm:text-lg leading-loose font-medium text-slate-900 whitespace-pre-line break-words"
              style={{ fontFamily: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', serif" }}
            >
              {current.urdu}
            </p>
          ) : null}

          {current.kind === 'poetry' && current.roman ? (
            <p className="text-sm font-medium text-slate-700 whitespace-pre-line leading-relaxed border-l-2 border-blue-600 pl-3">
              {current.roman}
            </p>
          ) : null}

          {current.kind === 'quote' ? (
            <>
              <p className="font-display text-base sm:text-[17px] font-semibold text-slate-900 leading-relaxed">
                &ldquo;{current.text}&rdquo;
              </p>
              {current.roman ? (
                <p className="text-xs text-slate-500 leading-relaxed">{current.roman}</p>
              ) : null}
            </>
          ) : current.text ? (
            <p className="text-xs text-slate-500 leading-relaxed">{current.text}</p>
          ) : null}

          <p className="text-xs font-semibold text-blue-600 pt-1">— {current.author}</p>
        </div>
      )}
    </div>
  );
}
