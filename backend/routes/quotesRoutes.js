import { Router } from 'express';
import { QUOTES_BANK } from '../data/quotesBank.js';

const router = Router();

// Rolling in-memory pool of freshly fetched public online quotes (Stoic, ZenQuotes, DummyJSON)
let onlinePool = [];
let lastFetchAt = 0;
const REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

async function fetchJsonWithTimeout(url, timeoutMs = 2600) {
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
    return Math.random() > 0.5 ? 'Sigma Level' : 'Working Alone';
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

async function refreshOnlinePool() {
  const now = Date.now();
  if (onlinePool.length >= 25 && now - lastFetchAt < REFRESH_INTERVAL_MS) return;
  lastFetchAt = now;

  const collected = [];

  const [zenData, stoicData, dummyData] = await Promise.all([
    fetchJsonWithTimeout('https://zenquotes.io/api/quotes'),
    fetchJsonWithTimeout('https://stoic-quotes.com/api/quotes?num=15'),
    fetchJsonWithTimeout('https://dummyjson.com/quotes?limit=30&skip=' + Math.floor(Math.random() * 120)),
  ]);

  if (Array.isArray(zenData)) {
    for (const item of zenData) {
      if (!item?.q || item.q.length > 220 || /too many requests/i.test(item.q)) continue;
      collected.push({
        id: `zen-${Buffer.from(item.q.slice(0, 28)).toString('base64url')}`,
        kind: 'quote',
        theme: classifyTheme(item.q),
        text: String(item.q).trim(),
        author: String(item.a || 'Unknown').trim(),
        source: 'online',
      });
    }
  }

  if (Array.isArray(stoicData)) {
    for (const item of stoicData) {
      if (!item?.text || item.text.length > 220) continue;
      collected.push({
        id: `stoic-${Buffer.from(item.text.slice(0, 28)).toString('base64url')}`,
        kind: 'quote',
        theme: classifyTheme(item.text),
        text: String(item.text).trim(),
        author: String(item.author || 'Stoic Philosopher').trim(),
        source: 'online',
      });
    }
  }

  if (Array.isArray(dummyData?.quotes)) {
    for (const item of dummyData.quotes) {
      if (!item?.quote || item.quote.length > 220) continue;
      collected.push({
        id: `dj-${item.id}`,
        kind: 'quote',
        theme: classifyTheme(item.quote),
        text: String(item.quote).trim(),
        author: String(item.author || 'Unknown').trim(),
        source: 'online',
      });
    }
  }

  if (collected.length > 0) {
    const seen = new Set(onlinePool.map((q) => q.text.toLowerCase()));
    for (const q of collected) {
      const key = q.text.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        onlinePool.push(q);
      }
    }
    if (onlinePool.length > 180) {
      onlinePool = onlinePool.slice(-180);
    }
  }
}

router.get('/random', async (req, res) => {
  const excludeRaw = String(req.query.exclude || '').trim();
  const excludedIds = new Set(
    excludeRaw
      ? excludeRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : []
  );

  // Warm or fetch from public online APIs without ever blocking longer than ~2.6s
  if (onlinePool.length === 0) {
    await refreshOnlinePool();
  } else if (Date.now() - lastFetchAt >= REFRESH_INTERVAL_MS) {
    void refreshOnlinePool();
  }

  // Blend ~60% rich local quotes & Urdu/English poetry with ~40% live online book/stoic quotes
  const useOnline = onlinePool.length > 0 && Math.random() < 0.4;
  let primaryPool = useOnline ? onlinePool : QUOTES_BANK;
  let candidates = primaryPool.filter((q) => !excludedIds.has(q.id));

  if (candidates.length === 0) {
    const combined = [...QUOTES_BANK, ...onlinePool];
    candidates = combined.filter((q) => !excludedIds.has(q.id));
    if (candidates.length === 0) candidates = combined;
  }

  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  res.json(picked);
});

export default router;
