import { Router } from 'express';
import {
  fetchJsonWithTimeout,
  fetchTextWithTimeout,
  normalizeUrlKey,
  parseRssOrAtomFeed,
} from '../utils/feedParser.js';

const router = Router();

const CACHE_TTL_MS = 30 * 60 * 1000;

let toolsCache = null;
let toolsCachedAt = 0;
let toolsInFlight = null;

let videosCache = null;
let videosCachedAt = 0;
let videosInFlight = null;

const YOUTUBE_CHANNELS = [
  // Coding & Engineering
  { id: 'UCsBjURrPoezykLs9EqgamOA', name: 'Fireship', scope: 'Coding', limit: 4 },
  { id: 'UCFbNIlppjAuEX4znoulh0Cw', name: 'Web Dev Simplified', scope: 'Coding', limit: 4 },
  { id: 'UCJZv4d5rbIKd4QHMPkcABCw', name: 'Kevin Powell', scope: 'Coding', limit: 4 },
  { id: 'UC29ju8bIPH5as8OGnQzwJyA', name: 'Traversy Media', scope: 'Coding', limit: 4 },
  { id: 'UC_mYaQAE6-71rjSN6CeCA-g', name: 'NeetCode', scope: 'Coding', limit: 4 },
  { id: 'UC4JX40jDee_tINbkjycV4Sg', name: 'Tech With Tim', scope: 'Coding', limit: 4 },
  { id: 'UC9x0AN7BWHpCDHSm9NiJFJQ', name: 'NetworkChuck', scope: 'Coding', limit: 4 },
  // PC / Windows / Linux / Hardware
  { id: 'UCg6gPGh8HU2U01vaFCAsvmQ', name: 'Chris Titus Tech', scope: 'PC', limit: 4 },
  { id: 'UCQSpnDG3YsFNf5-qHocF-WQ', name: 'ThioJoe', scope: 'PC', limit: 4 },
  { id: 'UCXuqSBlHAE6Xw-yeJA0Tunw', name: 'Linus Tech Tips', scope: 'PC', limit: 4 },
  { id: 'UCeeFfhMcJa1kjtfZAGskOCA', name: 'TechLinked', scope: 'PC', limit: 4 },
  // Mobile & Tablet (auto-classified by title/summary into Tablet, PC, or Mobile)
  { id: 'UCBJycsmduvYEL83R_U4JriQ', name: 'MKBHD', scope: 'Mobile', limit: 6 },
  { id: 'UCMiJRAwDNSNzuYeN2uWa0pA', name: 'Mrwhosetheboss', scope: 'Mobile', limit: 6 },
  { id: 'UCVYamHliCI9rw1tHR1xbkfw', name: 'Dave2D', scope: 'Mobile', limit: 6 },
];

function classifyVideoScope(title = '', summary = '', fallbackScope = 'Coding') {
  if (fallbackScope === 'Coding') return 'Coding';
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(ipad|tablet|galaxy tab|surface pro|surface go|kindle|remarkable|xiaomi pad|oneplus pad|tab s\d)\b/.test(text)) {
    return 'Tablet';
  }
  if (/\b(laptop|macbook|thinkpad|notebook|windows 11|linux|desktop|gpu|rtx|radeon|cpu|pc\b|monitor|keyboard|ssd|steam deck)\b/.test(text)) {
    return 'PC';
  }
  if (/\b(iphone|android|pixel|samsung|galaxy|smartphone|phone|ios|oneplus|xiaomi|foldable)\b/.test(text)) {
    return 'Mobile';
  }
  return fallbackScope;
}

function classifyToolCategory(text = '') {
  const lower = text.toLowerCase();
  if (/\b(convert|converter|yaml|csv|pdf|image|video|audio|format|markdown|minify|compress|transpile|svg)\b/.test(lower)) {
    return 'Conversion & Media';
  }
  if (/\b(ai|llm|agent|gpt|gemini|claude|mcp|rag|prompt|copilot|model|ollama|inference|embedding)\b/.test(lower)) {
    return 'AI Coding & Agents';
  }
  return 'Developer Utilities';
}

function derivePurpose(description = '', category = '') {
  const clean = String(description || '').trim();
  if (clean.length > 0 && clean.length <= 92) return clean;
  if (category === 'AI Coding & Agents') return 'Accelerating AI-assisted coding, research, and agent workflows';
  if (category === 'Conversion & Media') return 'Converting, optimizing, or transforming files and structured data';
  return 'Streamlining daily engineering, debugging, and open-source workflows';
}

const SPAM_REPO_RE = /\b(vpn|fanqiang|shadowsocks|v2ray|trojan|clash|crack|keygen|pirat|torrent|warez|bypass|unblock|free-proxy|tizi|ssr|gfw)\b/i;

export function isCleanDeveloperRepo(repo = {}) {
  const name = String(repo?.name || '');
  const desc = String(repo?.description || '');
  const topics = Array.isArray(repo?.topics) ? repo.topics.join(' ') : '';
  const combined = `${name} ${desc} ${topics}`;
  if (!name || SPAM_REPO_RE.test(combined)) return false;
  // Require meaningful English/Latin text so feed stays readable for our audience
  const latinMatches = combined.match(/[A-Za-z]/g) || [];
  if (latinMatches.length < 6) return false;
  // Exclude noisy CJK-dominant descriptions
  const nonLatinMatches = desc.match(/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g) || [];
  if (desc.length > 0 && nonLatinMatches.length / desc.length > 0.25) return false;
  return true;
}

async function fetchLiveTools() {
  const sinceDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [ghAiRes, ghDevRes, showHnRes] = await Promise.allSettled([
    fetchJsonWithTimeout(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(`topic:ai-tools stars:>500 pushed:>=${sinceDate}`)}&sort=stars&order=desc&per_page=18`,
      6500,
      { Accept: 'application/vnd.github+json' }
    ),
    fetchJsonWithTimeout(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(`topic:developer-tools stars:>500 pushed:>=${sinceDate}`)}&sort=stars&order=desc&per_page=18`,
      6500,
      { Accept: 'application/vnd.github+json' }
    ),
    fetchJsonWithTimeout(
      'https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=18',
      6000
    ),
  ]);

  const collected = [];

  const pushRepoList = (res, sourceLabel) => {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value?.items)) return;
    for (const repo of res.value.items) {
      if (!isCleanDeveloperRepo(repo)) continue;
      const targetUrl = repo.homepage && /^https?:\/\//i.test(repo.homepage) ? repo.homepage : repo.html_url;
      if (!targetUrl || !repo.name) continue;
      const desc = String(repo.description || 'Active open-source project trending on GitHub.').trim();
      const topics = Array.isArray(repo.topics) ? repo.topics.slice(0, 4) : [];
      const category = classifyToolCategory(`${repo.name} ${desc} ${topics.join(' ')}`);
      collected.push({
        id: `gh-${repo.id}`,
        name: repo.name,
        url: targetUrl,
        sourceUrl: repo.html_url,
        category,
        pricing: 'Open Source',
        description: desc.length > 165 ? `${desc.slice(0, 162).trimEnd()}...` : desc,
        purpose: derivePurpose(desc, category),
        tags: [...topics, repo.language].filter(Boolean).slice(0, 4),
        stars: Number(repo.stargazers_count) || 0,
        updatedAt: repo.pushed_at || repo.updated_at || new Date().toISOString(),
        source: sourceLabel,
        isLiveNew: true,
      });
    }
  };

  pushRepoList(ghAiRes, 'GitHub AI');
  pushRepoList(ghDevRes, 'GitHub Dev');

  if (showHnRes.status === 'fulfilled' && Array.isArray(showHnRes.value?.hits)) {
    for (const hit of showHnRes.value.hits) {
      if (!hit?.url || !/^https?:\/\//i.test(hit.url) || !hit.title) continue;
      const cleanTitle = String(hit.title).replace(/^Show HN:\s*/i, '').trim();
      const [rawName, ...rest] = cleanTitle.split(/\s+[–—-]\s+/);
      const name = (rawName || cleanTitle).slice(0, 56).trim();
      const desc = rest.length > 0 ? rest.join(' — ').trim() : cleanTitle;
      const category = classifyToolCategory(cleanTitle);
      collected.push({
        id: `showhn-${hit.objectID}`,
        name,
        url: hit.url,
        sourceUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        category,
        pricing: 'Web Tool',
        description: desc.length > 165 ? `${desc.slice(0, 162).trimEnd()}...` : desc,
        purpose: derivePurpose(desc, category),
        tags: ['show-hn', 'new'],
        stars: Number(hit.points) || 0,
        updatedAt: hit.created_at || new Date().toISOString(),
        source: 'Show HN',
        isLiveNew: true,
      });
    }
  }

  // Deduplicate by normalized URL
  const seen = new Set();
  const deduped = [];
  for (const item of collected) {
    const key = normalizeUrlKey(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  return {
    tools: deduped,
    count: deduped.length,
    fetchedAt: new Date().toISOString(),
  };
}

async function getLiveTools(forceRefresh = false) {
  if (!forceRefresh && toolsCache && Date.now() - toolsCachedAt < CACHE_TTL_MS) {
    return toolsCache;
  }
  if (!toolsInFlight) {
    toolsInFlight = fetchLiveTools()
      .then((payload) => {
        if (payload.tools.length > 0) {
          toolsCache = payload;
          toolsCachedAt = Date.now();
          return payload;
        }
        return toolsCache || payload;
      })
      .finally(() => {
        toolsInFlight = null;
      });
  }
  return toolsInFlight;
}

async function fetchLiveVideosAndArticles() {
  const [devtoTipsRes, ...ytResults] = await Promise.allSettled([
    fetchJsonWithTimeout('https://dev.to/api/articles?tag=tips&top=30&per_page=12', 5500),
    ...YOUTUBE_CHANNELS.map((ch) =>
      fetchTextWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, 6000)
    ),
  ]);

  const byScope = { Coding: [], PC: [], Mobile: [], Tablet: [] };
  const seenIds = new Set();

  ytResults.forEach((res, idx) => {
    const ch = YOUTUBE_CHANNELS[idx];
    if (res.status !== 'fulfilled' || !res.value) return;
    const parsed = parseRssOrAtomFeed(res.value, { source: ch.name, limit: ch.limit });
    for (const item of parsed) {
      if (!item.videoId || seenIds.has(item.videoId)) continue;
      seenIds.add(item.videoId);
      const scope = classifyVideoScope(item.title, item.summary, ch.scope);
      const bucket = byScope[scope] || byScope.Coding;
      bucket.push({
        id: `yt-${item.videoId}`,
        videoId: item.videoId,
        title: item.title,
        channel: item.author || ch.name,
        scope,
        publishedAt: item.publishedAt,
        summary: item.summary || '',
        thumbnail: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&rel=0`,
      });
    }
  });

  // Sort each scope newest first and interleave so every device scope appears near the top
  const scopeLists = Object.values(byScope).map((arr) =>
    arr.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  );

  const videos = [];
  const maxLen = scopeLists.reduce((m, l) => Math.max(m, l.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const list of scopeLists) {
      if (list[i]) videos.push(list[i]);
    }
  }

  const liveArticles =
    devtoTipsRes.status === 'fulfilled' && Array.isArray(devtoTipsRes.value)
      ? devtoTipsRes.value
          .filter((a) => a?.title && a?.url)
          .map((a) => ({
            id: `tip-art-${a.id}`,
            title: String(a.title).trim(),
            url: a.url,
            author: a.user?.name || a.user?.username || 'Dev.to',
            publishedAt: a.published_at || new Date().toISOString(),
            readingMinutes: Number(a.reading_time_minutes) || 2,
            reactions: Number(a.positive_reactions_count) || 0,
            tags: Array.isArray(a.tag_list) ? a.tag_list.slice(0, 4) : [],
            description: String(a.description || '').trim().slice(0, 180),
          }))
      : [];

  return {
    videos,
    liveArticles,
    scopeCounts: {
      All: videos.length,
      Coding: byScope.Coding.length,
      PC: byScope.PC.length,
      Mobile: byScope.Mobile.length,
      Tablet: byScope.Tablet.length,
    },
    fetchedAt: new Date().toISOString(),
  };
}

async function getLiveVideos(forceRefresh = false) {
  if (!forceRefresh && videosCache && Date.now() - videosCachedAt < CACHE_TTL_MS) {
    return videosCache;
  }
  if (!videosInFlight) {
    videosInFlight = fetchLiveVideosAndArticles()
      .then((payload) => {
        if (payload.videos.length > 0 || payload.liveArticles.length > 0) {
          videosCache = payload;
          videosCachedAt = Date.now();
          return payload;
        }
        return videosCache || payload;
      })
      .finally(() => {
        videosInFlight = null;
      });
  }
  return videosInFlight;
}

router.get('/tools', async (req, res, next) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const payload = await getLiveTools(forceRefresh);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get('/videos', async (req, res, next) => {
  try {
    const scope = String(req.query.scope || 'All').trim();
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const payload = await getLiveVideos(forceRefresh);

    const filteredVideos =
      scope && scope !== 'All'
        ? payload.videos.filter((v) => v.scope.toLowerCase() === scope.toLowerCase())
        : payload.videos;

    res.json({
      videos: filteredVideos,
      liveArticles: payload.liveArticles,
      scopeCounts: payload.scopeCounts,
      fetchedAt: payload.fetchedAt,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
