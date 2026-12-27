import crypto from 'crypto';
import { Router } from 'express';
import Quote from '../models/Quote.js';
import { getDbStatus } from '../config/db.js';
import { QUOTES_BANK } from '../data/quotesBank.js';

const router = Router();

let lastSyncedDate = '';
let syncInFlight = null;
let memoryDailyQuotes = [];

const POOL_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedPool = null;
let cachedPoolAt = 0;

function invalidateQuotePoolCache() {
  cachedPool = null;
  cachedPoolAt = 0;
}

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isNearCurrentDay(dateISO) {
  const parsed = Date.parse(`${dateISO}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return false;
  const diffDays = Math.abs(parsed - Date.now()) / (24 * 60 * 60 * 1000);
  return diffDays <= 1.6;
}

function makeQuoteKey(text = '', urdu = '') {
  const basis = `${String(text || '').trim().toLowerCase()}|${String(urdu || '').trim()}`;
  return crypto.createHash('sha1').update(basis).digest('hex').slice(0, 20);
}

function stableHashInt(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

async function fetchJsonWithTimeout(url, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function classifyTheme(text) {
  const t = String(text || '').toLowerCase();
  if (/(alone|solitude|silence|quiet|yourself|mind|master|control|critic|fear)/.test(t)) {
    return 'Working Alone';
  }
  if (/(fail|mistake|fall|loss|defeat|obstacle|pain|hardship|struggle|wound)/.test(t)) {
    return 'Failure';
  }
  if (/(again|rise|restart|begin|persist|never give up|continue|courage)/.test(t)) {
    return 'Trying Again';
  }
  if (/(habit|daily|every day|discipline|consisten|patient|repeat|time)/.test(t)) {
    return 'Consistency';
  }
  if (/(work|effort|sweat|labor|action|do it|craft|build|grind|hustle)/.test(t)) {
    return 'Hardworking';
  }
  return 'Success Level';
}

/**
 * Generates 2 fresh authentic Urdu/English poetry & discipline quotes once per day via Gemini
 * (only if GEMINI_API_KEY is configured), so the MongoDB bank genuinely grows with Urdu poetry too.
 */
async function fetchDailyGeminiAdditions(dateISO) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return [];

  const prompt = [
    `Date: ${dateISO}. Generate 2 fresh, authentic, high-impact entries for a developer & self-improvement tracker:`,
    '1) One powerful English quote about hardworking, consistency, failure, trying again, working alone, or discipline.',
    '2) One authentic, deeply meaningful 2-line Urdu shayari couplet (with urdu Nastaliq text, clean roman Urdu, and concise English meaning) about consistency, solitude, resilience, or rising after failure.',
    'Return ONLY valid JSON array of 2 objects matching this exact schema:',
    '[{"kind":"quote","theme":"Consistency","text":"...","urdu":"","roman":"","author":"..."},{"kind":"poetry","theme":"Trying Again","text":"English meaning...","urdu":"Line 1\\nLine 2","roman":"Line 1\\nLine 2","author":"..."}]',
  ].join('\n');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.95,
            maxOutputTokens: 550,
            responseMimeType: 'application/json',
          },
        }),
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return [];
    const data = await resp.json();
    const raw = (data?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((it) => it && typeof it.text === 'string' && it.text.trim().length >= 12)
      .map((it) => ({
        kind: it.kind === 'poetry' && it.urdu ? 'poetry' : 'quote',
        theme: String(it.theme || classifyTheme(it.text)).trim(),
        text: String(it.text).trim().slice(0, 260),
        urdu: String(it.urdu || '').trim().slice(0, 260),
        roman: String(it.roman || '').trim().slice(0, 260),
        author: String(it.author || 'Anonymous').trim().slice(0, 80),
        addedDate: dateISO,
        source: 'daily-gemini',
      }));
  } catch {
    return [];
  }
}

/**
 * Automatically pulls brand-new quotes & poetry once per calendar day
 * and persists them into MongoDB Atlas (deduplicated) so the collection grows every day.
 */
async function syncDailyQuotes(dateISO) {
  const incoming = [];

  const [zenData, stoicData, dummyData, geminiEntries] = await Promise.all([
    fetchJsonWithTimeout('https://zenquotes.io/api/quotes'),
    fetchJsonWithTimeout('https://stoic-quotes.com/api/quotes?num=8'),
    fetchJsonWithTimeout(
      `https://dummyjson.com/quotes?limit=12&skip=${stableHashInt(dateISO) % 140}`
    ),
    fetchDailyGeminiAdditions(dateISO),
  ]);

  if (Array.isArray(geminiEntries)) {
    incoming.push(...geminiEntries);
  }

  if (Array.isArray(zenData)) {
    for (const item of zenData.slice(0, 6)) {
      if (!item?.q || item.q.length > 220 || /too many requests/i.test(item.q)) continue;
      incoming.push({
        kind: 'quote',
        theme: classifyTheme(item.q),
        text: String(item.q).trim(),
        urdu: '',
        roman: '',
        author: String(item.a || 'Unknown').trim(),
        addedDate: dateISO,
        source: 'zenquotes',
      });
    }
  }

  if (Array.isArray(stoicData)) {
    for (const item of stoicData.slice(0, 5)) {
      if (!item?.text || item.text.length > 220) continue;
      incoming.push({
        kind: 'quote',
        theme: classifyTheme(item.text),
        text: String(item.text).trim(),
        urdu: '',
        roman: '',
        author: String(item.author || 'Stoic Philosopher').trim(),
        addedDate: dateISO,
        source: 'stoic',
      });
    }
  }

  if (Array.isArray(dummyData?.quotes)) {
    for (const item of dummyData.quotes.slice(0, 5)) {
      if (!item?.quote || item.quote.length > 220) continue;
      incoming.push({
        kind: 'quote',
        theme: classifyTheme(item.quote),
        text: String(item.quote).trim(),
        urdu: '',
        roman: '',
        author: String(item.author || 'Unknown').trim(),
        addedDate: dateISO,
        source: 'dummyjson',
      });
    }
  }

  if (incoming.length === 0) return;

  if (getDbStatus() === 'mongodb') {
    const ops = incoming.map((q) => {
      const quoteKey = makeQuoteKey(q.text, q.urdu);
      return {
        updateOne: {
          filter: { quoteKey },
          update: { $setOnInsert: { ...q, quoteKey } },
          upsert: true,
        },
      };
    });
    try {
      await Quote.bulkWrite(ops, { ordered: false });
      invalidateQuotePoolCache();
    } catch {
      // ignore individual duplicate key races
    }
  } else {
    const existingKeys = new Set(memoryDailyQuotes.map((q) => q.id));
    let addedAny = false;
    for (const q of incoming) {
      const key = `db-${makeQuoteKey(q.text, q.urdu)}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        memoryDailyQuotes.push({ id: key, ...q });
        addedAny = true;
      }
    }
    if (addedAny) invalidateQuotePoolCache();
  }
}

async function ensureDailySynced(dateISO) {
  if (!isNearCurrentDay(dateISO)) return;
  if (lastSyncedDate === dateISO) return;

  if (getDbStatus() === 'mongodb') {
    const alreadyHasToday = await Quote.exists({ addedDate: dateISO });
    if (alreadyHasToday) {
      lastSyncedDate = dateISO;
      return;
    }
  }

  if (!syncInFlight) {
    syncInFlight = syncDailyQuotes(dateISO)
      .then(() => {
        lastSyncedDate = dateISO;
      })
      .finally(() => {
        syncInFlight = null;
      });
  }
  await syncInFlight;
}

let dailyQuoteSchedulerTimer = null;

/**
 * Automatically ensures fresh quotes & Urdu/English poetry are ingested once per day
 * into MongoDB Atlas even while the server runs unattended across midnight.
 */
export function startDailyQuoteScheduler() {
  if (dailyQuoteSchedulerTimer) return;
  const runTick = () => {
    void ensureDailySynced(todayISO()).catch(() => {});
  };
  setTimeout(runTick, 4000);
  dailyQuoteSchedulerTimer = setInterval(runTick, 60 * 60 * 1000);
}

async function loadCombinedPool() {
  if (cachedPool && Date.now() - cachedPoolAt < POOL_CACHE_TTL_MS) {
    return cachedPool;
  }

  let stored = [];
  if (getDbStatus() === 'mongodb') {
    const docs = await Quote.find()
      .sort({ addedDate: -1, createdAt: -1, quoteKey: 1 })
      .limit(300)
      .lean();
    stored = docs.map((d) => ({
      id: `db-${d.quoteKey || d._id}`,
      kind: d.kind || 'quote',
      theme: d.theme || 'Hardworking',
      text: d.text,
      urdu: d.urdu || '',
      roman: d.roman || '',
      author: d.author || 'Unknown',
      addedDate: d.addedDate || '',
      source: d.source || 'online',
    }));
  } else {
    stored = memoryDailyQuotes;
  }

  // Deduplicate combined pool (stored daily additions + rich curated Urdu/English bank)
  const seen = new Set();
  const merged = [];
  for (const q of [...stored, ...QUOTES_BANK]) {
    const sig = String(q.text || q.urdu || '').trim().toLowerCase();
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    merged.push(q);
  }
  const result = { stored, merged };
  cachedPool = result;
  cachedPoolAt = Date.now();
  return result;
}

/**
 * GET /api/quotes/daily?date=YYYY-MM-DD
 * Returns the deterministic Quote/Poetry of the Day (changes ONLY when the calendar day changes).
 * Daily external ingestion runs asynchronously in the background so responses stay instant.
 */
router.get('/daily', async (req, res, next) => {
  try {
    const rawDate = String(req.query.date || '').trim();
    const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();

    if (lastSyncedDate !== dateISO) {
      void ensureDailySynced(dateISO).catch(() => {});
    }
    const { stored, merged } = await loadCombinedPool();

    // Prefer today's newly ingested entries on alternating days, blended smoothly across the whole bank
    const todaysFresh = stored.filter((q) => q.addedDate === dateISO);
    const pool = todaysFresh.length > 0 ? todaysFresh : merged;
    const idx = stableHashInt(`devtracker-day-${dateISO}`) % pool.length;
    const picked = pool[idx];

    res.json({
      ...picked,
      dailyDate: dateISO,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/quotes/random?exclude=id1,id2
 * Called ONLY when the user manually clicks Refresh.
 */
router.get('/random', async (req, res, next) => {
  try {
    const dateISO = todayISO();
    if (lastSyncedDate !== dateISO) {
      void ensureDailySynced(dateISO);
    }

    const excludeRaw = String(req.query.exclude || '').trim();
    const excludedIds = new Set(
      excludeRaw
        ? excludeRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    );

    const { merged } = await loadCombinedPool();
    let candidates = merged.filter((q) => !excludedIds.has(q.id));
    if (candidates.length === 0) candidates = merged;

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    res.json(picked);
  } catch (err) {
    next(err);
  }
});

export default router;
