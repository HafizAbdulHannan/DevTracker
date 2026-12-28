const DEFAULT_HEADERS = {
  Accept: 'application/json, application/xml, text/xml, application/atom+xml, application/rss+xml;q=0.9, */*;q=0.8',
  'User-Agent': 'DevTracker/1.0 (+https://github.com/HafizAbdulHannan/DevTracker)',
};

export async function fetchTextWithTimeout(url, timeoutMs = 5500, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { ...DEFAULT_HEADERS, ...headers },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonWithTimeout(url, timeoutMs = 5500, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        ...DEFAULT_HEADERS,
        Accept: 'application/json',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(raw = '') {
  if (!raw) return '';
  let str = String(raw);
  // Unwrap CDATA sections
  str = str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');
  // Decode named & numeric entities
  str = str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&rsquo;/gi, "'")
    .replace(/&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, '-')
    .replace(/&mdash;/gi, '-')
    .replace(/&hellip;/gi, '...')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
  return str.trim();
}

function stripHtml(raw = '') {
  if (!raw) return '';
  const decoded = decodeXmlEntities(raw);
  return decodeXmlEntities(
    decoded
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSafeUrl(url = '') {
  const clean = decodeXmlEntities(String(url || '')).trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return '';
}

export function normalizeUrlKey(url = '') {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    parsed.searchParams.delete('utm_source');
    parsed.searchParams.delete('utm_medium');
    parsed.searchParams.delete('utm_campaign');
    parsed.searchParams.delete('utm_content');
    parsed.searchParams.delete('utm_term');
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/$/, '')}${parsed.search}`.toLowerCase();
  } catch {
    return String(url || '').trim().toLowerCase();
  }
}

function extractTagContent(block, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const m = block.match(re);
    if (m && m[1]) return m[1];
  }
  return '';
}

function extractAllTagContents(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?(?:term=["']([^"']+)["'][^>]*\\/?>|>([\\s\\S]*?)<\\/${escaped}>)`, 'gi');
  const results = [];
  let m;
  while ((m = re.exec(block)) !== null && results.length < 8) {
    const val = stripHtml(m[1] || m[2] || '');
    if (val && val.length <= 40) results.push(val);
  }
  return results;
}

function extractLinkUrl(block) {
  // Prefer Atom rel="alternate" href="..."
  const altMatch = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i)
    || block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i);
  if (altMatch?.[1]) return extractSafeUrl(altMatch[1]);

  // Any Atom link href="..." (skipping image enclosures)
  const hrefMatches = [...block.matchAll(/<link\b([^>]*)\/?>/gi)];
  for (const hm of hrefMatches) {
    const attrs = hm[1] || '';
    if (/rel=["']enclosure["']/i.test(attrs)) continue;
    const h = attrs.match(/href=["']([^"']+)["']/i);
    if (h?.[1]) {
      const safe = extractSafeUrl(h[1]);
      if (safe) return safe;
    }
  }

  // Standard RSS <link>https://...</link>
  const rssLink = extractTagContent(block, ['link', 'guid']);
  return extractSafeUrl(rssLink);
}

function extractThumbnail(block, rawDescription = '') {
  const mediaThumb = block.match(/<media:thumbnail\b[^>]*url=["']([^"']+)["']/i);
  if (mediaThumb?.[1]) {
    const safe = extractSafeUrl(mediaThumb[1]);
    if (safe) return safe;
  }

  const mediaContent = block.match(/<media:content\b[^>]*url=["']([^"']+)["'][^>]*>/i);
  if (mediaContent?.[1]) {
    const tag = mediaContent[0] || '';
    if (!/type=["']video\//i.test(tag)) {
      const safe = extractSafeUrl(mediaContent[1]);
      if (safe && /\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(safe) || /medium=["']image["']/i.test(tag)) {
        return safe;
      }
      if (safe && !/\.mp4(\?|$)/i.test(safe)) return safe;
    }
  }

  const enclosure = block.match(/<enclosure\b([^>]*)\/?>/i);
  if (enclosure?.[1] && /type=["']image\//i.test(enclosure[1])) {
    const u = enclosure[1].match(/url=["']([^"']+)["']/i);
    if (u?.[1]) {
      const safe = extractSafeUrl(u[1]);
      if (safe) return safe;
    }
  }

  const decodedDesc = decodeXmlEntities(rawDescription);
  const imgMatch = decodedDesc.match(/<img\b[^>]*src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch?.[1]) return extractSafeUrl(imgMatch[1]);

  return '';
}

function extractAuthor(block, fallbackSource) {
  const creator = stripHtml(extractTagContent(block, ['dc:creator']));
  if (creator) return creator.slice(0, 60);

  const authorBlock = extractTagContent(block, ['author']);
  if (authorBlock) {
    const nestedName = stripHtml(extractTagContent(authorBlock, ['name']));
    const plain = nestedName || stripHtml(authorBlock);
    if (plain) return plain.slice(0, 60);
  }
  return fallbackSource;
}

export function parseRssOrAtomFeed(xmlText, { source = 'Feed', limit = 12 } = {}) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const blocks = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRe.exec(xmlText)) !== null && blocks.length < limit) {
    blocks.push(match[1]);
  }

  if (blocks.length === 0) {
    const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
    while ((match = entryRe.exec(xmlText)) !== null && blocks.length < limit) {
      blocks.push(match[1]);
    }
  }

  const items = [];
  for (const block of blocks) {
    const title = stripHtml(extractTagContent(block, ['title']));
    const videoId = stripHtml(extractTagContent(block, ['yt:videoId']));
    let url = extractLinkUrl(block);
    if (!url && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      url = `https://www.youtube.com/watch?v=${videoId}`;
    }
    if (!title || !url) continue;

    const rawDate = stripHtml(extractTagContent(block, ['pubDate', 'published', 'updated', 'dc:date']));
    const parsedTime = rawDate ? Date.parse(rawDate) : NaN;
    const publishedAt = Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : new Date().toISOString();

    const rawSummary = extractTagContent(block, ['description', 'summary', 'media:description', 'content']);
    const cleanSummary = stripHtml(rawSummary);
    const summary = cleanSummary.length > 200 ? `${cleanSummary.slice(0, 197).trimEnd()}...` : cleanSummary;

    const thumbnail = extractThumbnail(block, rawSummary);
    const author = extractAuthor(block, source);
    const categories = extractAllTagContents(block, 'category').slice(0, 4);

    items.push({
      title,
      url,
      publishedAt,
      author,
      summary,
      thumbnail,
      categories,
      videoId: /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : '',
      source,
    });
  }

  return items;
}
