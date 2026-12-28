import { Router } from 'express';
import {
  fetchJsonWithTimeout,
  fetchTextWithTimeout,
  normalizeUrlKey,
  parseRssOrAtomFeed,
} from '../utils/feedParser.js';

const router = Router();

const NEWS_CACHE_TTL_MS = 12 * 60 * 1000;
let newsCache = null;
let newsCachedAt = 0;
let newsInFlight = null;

const RSS_FEEDS = [
  { source: "Tom's Hardware", url: 'https://www.tomshardware.com/feeds/all', limit: 12 },
  { source: 'Notebookcheck', url: 'https://www.notebookcheck.net/RSS-Feed-Notebook-News.152.0.html', limit: 12 },
  { source: 'GSMArena', url: 'https://www.gsmarena.com/rss-news-reviews.php3', limit: 12 },
  { source: 'Android Authority', url: 'https://www.androidauthority.com/feed/', limit: 10 },
  { source: '9to5Mac', url: 'https://9to5mac.com/feed/', limit: 10 },
  { source: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', limit: 12 },
  { source: 'TechCrunch', url: 'https://techcrunch.com/feed/', limit: 10 },
  { source: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', limit: 10 },
];

function classifyTopic(title = '', tags = [], summary = '', source = '') {
  const text = `${title} ${(tags || []).join(' ')} ${summary}`.toLowerCase();

  if (/\b(ipad|galaxy tab|tablet|surface pro|surface go|kindle scribe|remarkable|xiaomi pad|oneplus pad|tab s\d|lenovo tab|e-ink tablet)\b/.test(text)) {
    return 'Tablets';
  }
  if (
    /\b(gpu|graphics card|geforce|rtx|gtx|radeon|rx \d|nvidia|amd ryzen|intel core|arc b\d|dlss|fsr|vram|cpu|processor|motherboard|ddr5|ssd|nvme|chipset|silicon|tsmc|benchmark|overclock|cooling|oled monitor|gaming monitor|psu|pcie)\b/.test(
      text
    )
  ) {
    return 'GPUs & Hardware';
  }
  if (
    /\b(laptop|notebook|macbook|thinkpad|ultrabook|chromebook|desktop pc|mini pc|gaming pc|workstation|windows 11|macos|steam deck|handheld pc|rog ally|legion go|mechanical keyboard)\b/.test(
      text
    )
  ) {
    return 'Laptops & PCs';
  }
  if (
    /\b(iphone|samsung galaxy|galaxy s\d|galaxy z|pixel \d|oneplus|xiaomi|redmi|poco|nothing phone|snapdragon|dimensity|smartphone|android \d|ios \d|mobile phone|foldable|flip phone)\b/.test(
      text
    ) ||
    source === 'GSMArena' ||
    source === 'Android Authority'
  ) {
    return 'Mobile Phones';
  }
  if (
    /\b(ai|llm|gpt|gemini|claude|openai|anthropic|deepseek|mistral|llama|copilot|agentic|machine learning|neural|diffusion|transformer|rag|mcp|model)\b/.test(
      text
    )
  ) {
    return 'AI & ML';
  }
  if (
    /\b(javascript|typescript|python|rust|golang|go \d|java\b|c\+\+|c#|kotlin|swift|dart|flutter|react|angular|vue|svelte|next\.js|node\.js|express|mongodb|postgres|sql|docker|kubernetes|git\b|linux|kernel|compiler|wasm|css|html|api|open source|github|framework|sdk|programming|developer|coding)\b/.test(
      text
    ) ||
    source === 'Dev.to'
  ) {
    return 'Programming';
  }
  return 'Tech & Cloud';
}

function normalizeHackerNews(data) {
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .filter((item) => item?.title)
    .map((item) => {
      const externalUrl = item.url || `https://news.ycombinator.com/item?id=${item.objectID}`;
      return {
        id: `hn-${item.objectID}`,
        title: String(item.title).trim(),
        url: externalUrl,
        discussionUrl: `https://news.ycombinator.com/item?id=${item.objectID}`,
        source: 'Hacker News',
        author: item.author || 'hn',
        publishedAt: item.created_at || new Date().toISOString(),
        summary: '',
        thumbnail: '',
        points: Number(item.points) || 0,
        commentsCount: Number(item.num_comments) || 0,
        readingMinutes: null,
        tags: [],
        topic: classifyTopic(item.title, [], '', 'Hacker News'),
      };
    });
}

function normalizeDevTo(data) {
  const list = Array.isArray(data) ? data : [];
  return list
    .filter((item) => item?.title && item?.url)
    .map((item) => {
      const tags = Array.isArray(item.tag_list)
        ? item.tag_list.slice(0, 4)
        : typeof item.tags === 'string'
        ? item.tags.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4)
        : [];
      const summary = String(item.description || '').trim().slice(0, 200);
      return {
        id: `devto-${item.id}`,
        title: String(item.title).trim(),
        url: item.url,
        discussionUrl: item.url,
        source: 'Dev.to',
        author: item.user?.name || item.user?.username || 'dev.to',
        publishedAt: item.published_at || new Date().toISOString(),
        summary,
        thumbnail: item.cover_image || item.social_image || '',
        points: Number(item.positive_reactions_count) || 0,
        commentsCount: Number(item.comments_count) || 0,
        readingMinutes: Number(item.reading_time_minutes) || 1,
        tags,
        topic: classifyTopic(item.title, tags, summary, 'Dev.to'),
      };
    });
}

function normalizeRssItems(parsedItems, source) {
  return parsedItems.map((item, idx) => {
    const slug = normalizeUrlKey(item.url).slice(-42).replace(/[^a-z0-9]/g, '');
    return {
      id: `${source.toLowerCase().replace(/[^a-z0-9]/g, '')}-${slug || idx}-${idx}`,
      title: item.title,
      url: item.url,
      discussionUrl: item.url,
      source,
      author: item.author || source,
      publishedAt: item.publishedAt,
      summary: item.summary || '',
      thumbnail: item.thumbnail || '',
      points: 0,
      commentsCount: 0,
      readingMinutes: null,
      tags: (item.categories || []).slice(0, 3),
      topic: classifyTopic(item.title, item.categories, item.summary, source),
    };
  });
}

async function fetchLiveDeveloperNews() {
  const [hnRes, devtoRes, ...rssResults] = await Promise.allSettled([
    fetchJsonWithTimeout('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=16'),
    fetchJsonWithTimeout('https://dev.to/api/articles?top=7&per_page=16'),
    ...RSS_FEEDS.map((feed) => fetchTextWithTimeout(feed.url, 6000)),
  ]);

  const buckets = [];
  const sourceStats = {};

  const hnItems = hnRes.status === 'fulfilled' ? normalizeHackerNews(hnRes.value) : [];
  if (hnItems.length) {
    buckets.push(hnItems);
    sourceStats['Hacker News'] = hnItems.length;
  }

  const devtoItems = devtoRes.status === 'fulfilled' ? normalizeDevTo(devtoRes.value) : [];
  if (devtoItems.length) {
    buckets.push(devtoItems);
    sourceStats['Dev.to'] = devtoItems.length;
  }

  rssResults.forEach((res, i) => {
    const feed = RSS_FEEDS[i];
    if (res.status !== 'fulfilled' || !res.value) return;
    const parsed = parseRssOrAtomFeed(res.value, { source: feed.source, limit: feed.limit });
    const normalized = normalizeRssItems(parsed, feed.source);
    if (normalized.length) {
      buckets.push(normalized);
      sourceStats[feed.source] = normalized.length;
    }
  });

  // Round-robin interleave across all reachable sources and deduplicate
  const seenUrls = new Set();
  const seenTitles = new Set();
  const combined = [];
  const maxLen = buckets.reduce((m, b) => Math.max(m, b.length), 0);

  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of buckets) {
      const art = bucket[i];
      if (!art) continue;
      const urlKey = normalizeUrlKey(art.url);
      const titleKey = art.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 72);
      if (seenUrls.has(urlKey) || (titleKey && seenTitles.has(titleKey))) continue;
      seenUrls.add(urlKey);
      if (titleKey) seenTitles.add(titleKey);
      combined.push(art);
    }
  }

  const topicCounts = { All: combined.length };
  for (const art of combined) {
    topicCounts[art.topic] = (topicCounts[art.topic] || 0) + 1;
  }

  return {
    articles: combined,
    availableSources: ['All', ...Object.keys(sourceStats)],
    topicCounts,
    fetchedAt: new Date().toISOString(),
    sources: sourceStats,
  };
}

async function getDeveloperNews(forceRefresh = false) {
  if (!forceRefresh && newsCache && Date.now() - newsCachedAt < NEWS_CACHE_TTL_MS) {
    return newsCache;
  }

  if (!newsInFlight) {
    newsInFlight = fetchLiveDeveloperNews()
      .then((payload) => {
        if (payload.articles.length > 0) {
          newsCache = payload;
          newsCachedAt = Date.now();
          return payload;
        }
        return newsCache || payload;
      })
      .finally(() => {
        newsInFlight = null;
      });
  }

  return newsInFlight;
}

router.get('/', async (req, res, next) => {
  try {
    const topic = String(req.query.topic || 'All').trim();
    const source = String(req.query.source || 'All').trim();
    const q = String(req.query.q || '').trim().toLowerCase();
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    const payload = await getDeveloperNews(forceRefresh);

    const filtered = payload.articles.filter((art) => {
      if (topic && topic !== 'All' && art.topic !== topic) return false;
      if (source && source !== 'All' && art.source !== source) return false;
      if (q) {
        const hay = `${art.title} ${art.summary || ''} ${art.author} ${art.source} ${art.topic} ${(art.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json({
      articles: filtered,
      totalAvailable: payload.articles.length,
      availableSources: payload.availableSources || ['All'],
      topicCounts: payload.topicCounts || { All: payload.articles.length },
      fetchedAt: payload.fetchedAt,
      sources: payload.sources,
      ...(payload.articles.length === 0
        ? { warning: 'Live developer news feeds could not be reached right now. Please try refreshing.' }
        : {}),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
