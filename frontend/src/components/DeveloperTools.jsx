import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Binary,
  Braces,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileCode2,
  GitCompare,
  Globe,
  Hash,
  KeyRound,
  Minimize2,
  Palette,
  RefreshCw,
  Regex,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { CURATED_DEV_TOOLS, TOOL_DIRECTORY_CATEGORIES } from '../data/aiToolsDirectory.js';
import { fetchLiveDevTools } from '../services/api.js';

const BUILTIN_TOOLS = [
  {
    id: 'json',
    label: 'JSON Formatter',
    icon: Braces,
    description: 'Format, prettify, minify, and validate raw JSON payloads strictly offline.',
    purpose: 'Cleaning API responses, config files, and spotting syntax errors quickly.',
    keywords: 'json format validate pretty minify parse syntax',
  },
  {
    id: 'data-convert',
    label: 'JSON / YAML / CSV / Query',
    icon: ArrowLeftRight,
    description: 'Convert structured data between JSON, YAML, CSV, and URL Query Strings.',
    purpose: 'Switching config files, API payloads, spreadsheet data, and query parameters.',
    keywords: 'convert converter yaml csv query string json transform table',
  },
  {
    id: 'units',
    label: 'Base, Storage & CSS Units',
    icon: Binary,
    description: 'Convert number bases (BIN/OCT/DEC/HEX), byte storage sizes, and CSS px/rem/em/pt.',
    purpose: 'Systems math, file-size budgeting, and responsive CSS typography.',
    keywords: 'unit converter base binary hex octal decimal bytes mb gb kb kib mib px rem em pt css',
  },
  {
    id: 'timestamp',
    label: 'Timestamp & Date',
    icon: Clock,
    description: 'Convert Unix epoch seconds/milliseconds to UTC, Local, ISO-8601, and back.',
    purpose: 'Debugging JWT claims, database timestamps, logs, and timezones.',
    keywords: 'unix epoch timestamp date time converter utc iso timezone milliseconds',
  },
  {
    id: 'hash',
    label: 'SHA Hash & Verify',
    icon: Hash,
    description: 'Generate SHA-1, SHA-256, SHA-384, and SHA-512 digests with Web Crypto API.',
    purpose: 'Checking file integrity, verifying webhook signatures, and testing hashes.',
    keywords: 'hash sha256 sha512 sha1 sha384 checksum crypto verify digest',
  },
  {
    id: 'markdown',
    label: 'Markdown ↔ HTML',
    icon: FileCode2,
    description: 'Convert Markdown to escaped HTML with live preview, or HTML back to Markdown.',
    purpose: 'Authoring README files, changelogs, blog posts, and email templates.',
    keywords: 'markdown html converter preview readme md docs',
  },
  {
    id: 'diff',
    label: 'Text & Code Diff',
    icon: GitCompare,
    description: 'Compare two snippets line-by-line with color-coded additions and removals.',
    purpose: 'Reviewing config changes, prompt edits, or pasted code diffs locally.',
    keywords: 'diff compare text code merge changes line',
  },
  {
    id: 'jwt',
    label: 'JWT Inspector',
    icon: KeyRound,
    description: 'Decode JWT headers, claims, issued-at, and expiry timestamps locally.',
    purpose: 'Inspecting auth tokens safely without pasting secrets to external servers.',
    keywords: 'jwt token decode auth bearer header payload exp',
  },
  {
    id: 'regex',
    label: 'Regex Tester',
    icon: Regex,
    description: 'Test regular expressions, flags, and match positions live.',
    purpose: 'Building form validators, log parsers, and text extraction patterns.',
    keywords: 'regex regexp pattern match test validate',
  },
  {
    id: 'codec',
    label: 'Base64 & URL',
    icon: ArrowLeftRight,
    description: 'UTF-8 safe Base64 and URL component encoder/decoder.',
    purpose: 'Encoding headers, data URIs, and query-safe URL parameters.',
    keywords: 'base64 url encode decode uri percent utf8',
  },
  {
    id: 'uuid',
    label: 'UUID & Secrets',
    icon: ShieldCheck,
    description: 'Generate cryptographically secure UUID v4 lists and random secrets.',
    purpose: 'Creating database IDs, API keys, and strong environment passwords.',
    keywords: 'uuid guid password secret token random crypto generator',
  },
  {
    id: 'color',
    label: 'Color & Contrast',
    icon: Palette,
    description: 'Convert HEX, RGB, and HSL values and verify WCAG AA/AAA text contrast.',
    purpose: 'Keeping UI text crisp and accessible in both Light and Dark themes.',
    keywords: 'color hex rgb hsl wcag contrast accessibility converter',
  },
];

// ---------- Pure-JS Helpers ----------
function safeUtf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return window.btoa(bin);
}

function safeBase64ToUtf8(b64) {
  const cleaned = b64.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);
  const bin = window.atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full =
    clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function luminance({ r, g, b }) {
  const c = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

function contrastRatio(hexA, hexB) {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const l1 = luminance(rgbA);
  const l2 = luminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function generateCryptoSecret(length = 24, { upper = true, lower = true, digits = true, symbols = true } = {}) {
  let pool = '';
  if (upper) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (lower) pool += 'abcdefghijkmnopqrstuvwxyz';
  if (digits) pool += '23456789';
  if (symbols) pool += '!@#$%^&*-_=+';
  if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const buf = new Uint32Array(length);
  window.crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i += 1) out += pool[buf[i] % pool.length];
  return out;
}

// JSON <-> YAML serializer/parser (covers common config structures cleanly)
function toYaml(value, indent = 0) {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (value === '' || /[:#\n\r"'[\]{}]|^\s|\s$/.test(value) || /^(true|false|null|\d+(\.\d+)?)$/i.test(value)) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object') {
          const nested = toYaml(item, indent + 1);
          const firstLine = nested.replace(/^\s+/, '');
          return `${pad}- ${firstLine}`;
        }
        return `${pad}- ${toYaml(item, indent + 1)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      if (v !== null && typeof v === 'object' && !(Array.isArray(v) && v.length === 0) && Object.keys(v).length > 0) {
        return `${pad}${k}:\n${toYaml(v, indent + 1)}`;
      }
      return `${pad}${k}: ${toYaml(v, indent + 1)}`;
    })
    .join('\n');
}

function parseYamlScalar(raw) {
  const s = raw.trim();
  if (s === 'null' || s === '~' || s === '') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      return JSON.parse(s);
    } catch {
      return s
        .slice(1, -1)
        .split(',')
        .map((p) => parseYamlScalar(p))
        .filter((p) => p !== '');
    }
  }
  return s;
}

function parseSimpleYaml(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (lines.length === 0) return {};

  const parseBlock = (startIdx, minIndent) => {
    const first = lines[startIdx];
    const firstTrim = first.trim();
    const isArr = firstTrim.startsWith('- ');
    const container = isArr ? [] : {};
    let i = startIdx;

    while (i < lines.length) {
      const line = lines[i];
      const indent = line.search(/\S/);
      if (indent < minIndent) break;
      const trimmed = line.trim();

      if (isArr) {
        if (!trimmed.startsWith('- ')) break;
        const rest = trimmed.slice(2).trim();
        const colonIdx = rest.indexOf(':');
        if (colonIdx > 0 && !rest.startsWith('"') && !rest.startsWith("'")) {
          const obj = {};
          const key = rest.slice(0, colonIdx).trim();
          const valRaw = rest.slice(colonIdx + 1).trim();
          if (valRaw) obj[key] = parseYamlScalar(valRaw);
          else if (i + 1 < lines.length && lines[i + 1].search(/\S/) > indent) {
            const sub = parseBlock(i + 1, lines[i + 1].search(/\S/));
            obj[key] = sub.value;
            i = sub.nextIdx - 1;
          }
          i += 1;
          while (i < lines.length && lines[i].search(/\S/) > indent && !lines[i].trim().startsWith('- ')) {
            const subLine = lines[i].trim();
            const sc = subLine.indexOf(':');
            if (sc > 0) {
              const sk = subLine.slice(0, sc).trim();
              const sv = subLine.slice(sc + 1).trim();
              obj[sk] = parseYamlScalar(sv);
            }
            i += 1;
          }
          container.push(obj);
          continue;
        }
        container.push(parseYamlScalar(rest));
        i += 1;
      } else {
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx === -1) {
          i += 1;
          continue;
        }
        const key = trimmed.slice(0, colonIdx).trim();
        const valRaw = trimmed.slice(colonIdx + 1).trim();
        if (valRaw !== '') {
          container[key] = parseYamlScalar(valRaw);
          i += 1;
        } else if (i + 1 < lines.length && lines[i + 1].search(/\S/) > indent) {
          const sub = parseBlock(i + 1, lines[i + 1].search(/\S/));
          container[key] = sub.value;
          i = sub.nextIdx;
        } else {
          container[key] = null;
          i += 1;
        }
      }
    }
    return { value: container, nextIdx: i };
  };

  return parseBlock(0, lines[0].search(/\S/)).value;
}

function jsonToCsv(data) {
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) return '';
  const headers = [...new Set(rows.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : ['value'])))];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(esc).join(','),
    ...rows.map((r) => headers.map((h) => esc(r && typeof r === 'object' ? r[h] : r)).join(',')),
  ].join('\n');
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function csvToJson(csv) {
  const lines = String(csv || '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) throw new Error('CSV needs a header row and at least one data row.');
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      const raw = (cols[i] ?? '').trim();
      obj[h || `col_${i + 1}`] = /^-?\d+(\.\d+)?$/.test(raw)
        ? Number(raw)
        : raw === 'true'
        ? true
        : raw === 'false'
        ? false
        : raw;
    });
    return obj;
  });
}

function jsonToQueryString(data) {
  const obj = Array.isArray(data) ? { items: data } : data;
  const params = new URLSearchParams();
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (Array.isArray(v)) params.set(k, v.join(','));
    else if (v !== null && typeof v === 'object') params.set(k, JSON.stringify(v));
    else if (v !== undefined && v !== null) params.set(k, String(v));
  });
  return params.toString();
}

function queryStringToJson(qs) {
  const clean = String(qs || '').trim().replace(/^\?/, '');
  const params = new URLSearchParams(clean);
  const out = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

// Safe escaped Markdown -> HTML converter
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer noopener">$1</a>');
}

function markdownToHtml(md) {
  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inCode = false;
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      closeList();
      if (!inCode) {
        out.push('<pre><code>');
        inCode = true;
      } else {
        out.push('</code></pre>');
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(line));
      continue;
    }
    if (/^###\s+/.test(line)) {
      closeList();
      out.push(`<h3>${inlineMd(line.replace(/^###\s+/, ''))}</h3>`);
    } else if (/^##\s+/.test(line)) {
      closeList();
      out.push(`<h2>${inlineMd(line.replace(/^##\s+/, ''))}</h2>`);
    } else if (/^#\s+/.test(line)) {
      closeList();
      out.push(`<h1>${inlineMd(line.replace(/^#\s+/, ''))}</h1>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inlineMd(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (/^>\s+/.test(line)) {
      closeList();
      out.push(`<blockquote>${inlineMd(line.replace(/^>\s+/, ''))}</blockquote>`);
    } else if (line.trim() === '') {
      closeList();
    } else {
      closeList();
      out.push(`<p>${inlineMd(line)}</p>`);
    }
  }
  closeList();
  if (inCode) out.push('</code></pre>');
  return out.join('\n');
}

function htmlToMarkdown(html) {
  return String(html || '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Line-by-line LCS diff
function computeLineDiff(beforeText, afterText) {
  const a = String(beforeText || '').split(/\r?\n/);
  const b = String(afterText || '').split(/\r?\n/);
  const n = a.length;
  const m = b.length;
  if (n * m > 120000) {
    return {
      rows: [{ type: 'same', line: 'Input too large for instant browser LCS diff (limit ~340 lines each).' }],
      added: 0,
      removed: 0,
    };
  }
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rows.push({ type: 'same', line: a[i], lnA: i + 1, lnB: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: 'remove', line: a[i], lnA: i + 1 });
      removed += 1;
      i += 1;
    } else {
      rows.push({ type: 'add', line: b[j], lnB: j + 1 });
      added += 1;
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ type: 'remove', line: a[i], lnA: i + 1 });
    removed += 1;
    i += 1;
  }
  while (j < m) {
    rows.push({ type: 'add', line: b[j], lnB: j + 1 });
    added += 1;
    j += 1;
  }
  return { rows, added, removed };
}

function CopyBtn({ value, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  const handle = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };
  return (
    <button
      type="button"
      onClick={() => void handle()}
      disabled={!value}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 disabled:opacity-45 cursor-pointer transition-colors"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dt-check-pop" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function DeveloperTools() {
  const [mode, setMode] = useState('builtin'); // 'builtin' | 'directory'
  const [globalSearch, setGlobalSearch] = useState('');
  const [tool, setTool] = useState('json');

  // External Directory + Live Discovery state
  const [dirCategory, setDirCategory] = useState('All');
  const [liveTools, setLiveTools] = useState([]);
  const [liveFetchedAt, setLiveFetchedAt] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');

  const loadLiveDirectory = useCallback(async ({ refresh = false } = {}) => {
    setLiveLoading(true);
    setLiveError('');
    try {
      const res = await fetchLiveDevTools({ refresh });
      setLiveTools(Array.isArray(res.tools) ? res.tools : []);
      setLiveFetchedAt(res.fetchedAt || '');
    } catch (err) {
      setLiveError(err.message || 'Could not fetch live trending tools right now.');
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'directory' && liveTools.length === 0 && !liveLoading) {
      void loadLiveDirectory();
    }
  }, [mode, liveTools.length, liveLoading, loadLiveDirectory]);

  // Global search matching for both tabs
  const searchQuery = globalSearch.trim().toLowerCase();
  const matchedBuiltinTools = useMemo(() => {
    if (!searchQuery) return BUILTIN_TOOLS;
    return BUILTIN_TOOLS.filter((t) =>
      `${t.label} ${t.description} ${t.purpose} ${t.keywords}`.toLowerCase().includes(searchQuery)
    );
  }, [searchQuery]);

  const allDirectoryTools = useMemo(() => {
    const merged = [...CURATED_DEV_TOOLS, ...liveTools];
    return merged;
  }, [liveTools]);

  const matchedDirectoryTools = useMemo(() => {
    return allDirectoryTools.filter((item) => {
      if (dirCategory === 'Live New Releases' && !item.isLiveNew) return false;
      if (dirCategory !== 'All' && dirCategory !== 'Live New Releases' && item.category !== dirCategory) {
        return false;
      }
      if (!searchQuery) return true;
      const hay = `${item.name} ${item.category} ${item.pricing} ${item.description} ${item.purpose} ${(item.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(searchQuery);
    });
  }, [allDirectoryTools, dirCategory, searchQuery]);

  const directoryGlobalMatchCount = useMemo(() => {
    if (!searchQuery) return allDirectoryTools.length;
    return allDirectoryTools.filter((item) =>
      `${item.name} ${item.category} ${item.pricing} ${item.description} ${item.purpose} ${(item.tags || []).join(' ')}`
        .toLowerCase()
        .includes(searchQuery)
    ).length;
  }, [allDirectoryTools, searchQuery]);

  // Auto-select first matching built-in tool when searching
  useEffect(() => {
    if (matchedBuiltinTools.length > 0 && !matchedBuiltinTools.some((t) => t.id === tool)) {
      setTool(matchedBuiltinTools[0].id);
    }
  }, [matchedBuiltinTools, tool]);

  // ---------- 1. JSON Formatter ----------
  const [jsonInput, setJsonInput] = useState(
    '{"app":"DevTracker","role":"Developer","features":["Compiler","Tools","Tips","News"]}'
  );
  const [jsonError, setJsonError] = useState('');
  const handleFormatJson = (indent = 2) => {
    try {
      const parsed = JSON.parse(jsonInput);
      setJsonInput(JSON.stringify(parsed, null, indent));
      setJsonError('');
    } catch (err) {
      setJsonError(err.message || 'Invalid JSON syntax.');
    }
  };

  // ---------- 2. Data Converter (JSON / YAML / CSV / QueryString) ----------
  const [convFrom, setConvFrom] = useState('json');
  const [convTo, setConvTo] = useState('yaml');
  const [convInput, setConvInput] = useState(
    '[\n  { "name": "DevTracker", "stack": "MERN", "active": true },\n  { "name": "Compiler", "stack": "Multi-Lang", "active": true }\n]'
  );
  const [convOutput, setConvOutput] = useState('');
  const [convError, setConvError] = useState('');

  const handleDataConvert = () => {
    setConvError('');
    try {
      let data;
      if (convFrom === 'json') data = JSON.parse(convInput);
      else if (convFrom === 'yaml') data = parseSimpleYaml(convInput);
      else if (convFrom === 'csv') data = csvToJson(convInput);
      else data = queryStringToJson(convInput);

      if (convTo === 'json') setConvOutput(JSON.stringify(data, null, 2));
      else if (convTo === 'yaml') setConvOutput(toYaml(data));
      else if (convTo === 'csv') setConvOutput(jsonToCsv(data));
      else setConvOutput(jsonToQueryString(data));
    } catch (err) {
      setConvError(err.message || 'Could not convert input format.');
    }
  };

  // ---------- 3. Number Base, Storage Size & CSS Units ----------
  const [baseDec, setBaseDec] = useState('255');
  const parsedInt = useMemo(() => {
    const n = parseInt(String(baseDec).trim(), 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }, [baseDec]);

  const [storageVal, setStorageVal] = useState('1024');
  const [storageUnit, setStorageUnit] = useState('MB');
  const storageBytes = useMemo(() => {
    const v = Number(storageVal);
    if (!Number.isFinite(v) || v < 0) return 0;
    const map = {
      B: 1,
      KB: 1e3,
      MB: 1e6,
      GB: 1e9,
      TB: 1e12,
      KiB: 1024,
      MiB: 1024 ** 2,
      GiB: 1024 ** 3,
    };
    return v * (map[storageUnit] || 1);
  }, [storageVal, storageUnit]);

  const [cssPx, setCssPx] = useState('16');
  const [rootPx, setRootPx] = useState('16');
  const pxNum = Number(cssPx) || 0;
  const rootNum = Math.max(1, Number(rootPx) || 16);

  // ---------- 4. Unix Timestamp Converter ----------
  const [nowEpoch, setNowEpoch] = useState(() => Math.floor(Date.now() / 1000));
  const [epochInput, setEpochInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 16));

  useEffect(() => {
    if (tool !== 'timestamp' || mode !== 'builtin') return undefined;
    const id = window.setInterval(() => setNowEpoch(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [tool, mode]);

  const epochDate = useMemo(() => {
    const num = Number(epochInput.trim());
    if (!Number.isFinite(num) || epochInput.trim() === '') return null;
    const ms = Math.abs(num) > 1e11 ? num : num * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [epochInput]);

  // ---------- 5. Web Crypto Hash Generator ----------
  const [hashInput, setHashInput] = useState('DevTracker — Build fast, stay consistent!');
  const [hashAlgo, setHashAlgo] = useState('SHA-256');
  const [hashValue, setHashValue] = useState('');
  const [hashCompare, setHashCompare] = useState('');

  useEffect(() => {
    let active = true;
    async function compute() {
      if (!window.crypto?.subtle) {
        if (active) setHashValue('Web Crypto API unavailable in this browser context.');
        return;
      }
      const bytes = new TextEncoder().encode(hashInput);
      const buf = await window.crypto.subtle.digest(hashAlgo, bytes);
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (active) setHashValue(hex);
    }
    void compute();
    return () => {
      active = false;
    };
  }, [hashInput, hashAlgo]);

  // ---------- 6. Markdown <-> HTML ----------
  const [mdMode, setMdMode] = useState('md2html');
  const [mdInput, setMdInput] = useState(
    '# DevTracker Release Notes\n\n- Added **12 built-in tools** and converters\n- Live **AI & Web Tools** directory\n\n> Keep shipping cleanly every day.\n\nVisit [GitHub](https://github.com/HafizAbdulHannan/DevTracker).'
  );
  const mdOutput = useMemo(
    () => (mdMode === 'md2html' ? markdownToHtml(mdInput) : htmlToMarkdown(mdInput)),
    [mdMode, mdInput]
  );

  // ---------- 7. Text & Code Diff ----------
  const [diffBefore, setDiffBefore] = useState(
    'const port = 3000;\nconst env = "dev";\nconst cache = false;\nconsole.log("Server starting...");'
  );
  const [diffAfter, setDiffAfter] = useState(
    'const port = process.env.PORT || 5000;\nconst env = "production";\nconst cache = true;\nconsole.log("Server ready on", port);'
  );
  const diffResult = useMemo(() => computeLineDiff(diffBefore, diffAfter), [diffBefore, diffAfter]);

  // ---------- 8. JWT Inspector ----------
  const [jwtInput, setJwtInput] = useState('');
  const jwtResult = useMemo(() => {
    const raw = jwtInput.trim();
    if (!raw) return null;
    const parts = raw.split('.');
    if (parts.length < 2) {
      return { error: 'A valid JWT has 3 dot-separated segments (header.payload.signature).' };
    }
    try {
      const header = JSON.parse(safeBase64ToUtf8(parts[0]));
      const payload = JSON.parse(safeBase64ToUtf8(parts[1]));
      const expMs = payload.exp ? Number(payload.exp) * 1000 : null;
      const iatMs = payload.iat ? Number(payload.iat) * 1000 : null;
      return { header, payload, expMs, iatMs, isExpired: expMs ? expMs < Date.now() : false };
    } catch {
      return { error: 'Could not decode Base64URL header or payload JSON.' };
    }
  }, [jwtInput]);

  // ---------- 9. Regex Tester ----------
  const [regexPattern, setRegexPattern] = useState('\\b[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}\\b');
  const [regexFlags, setRegexFlags] = useState('gi');
  const [regexText, setRegexText] = useState(
    'Contact dev@devtracker.app or support@example.com for API keys.'
  );
  const regexResult = useMemo(() => {
    if (!regexPattern) return { matches: [], error: '' };
    try {
      const cleanFlags = regexFlags.includes('g') ? regexFlags : `${regexFlags}g`;
      const re = new RegExp(regexPattern, cleanFlags);
      const matches = [];
      let m;
      let guard = 0;
      while ((m = re.exec(regexText)) !== null && guard < 100) {
        matches.push({ text: m[0], index: m.index });
        if (m[0].length === 0) re.lastIndex += 1;
        guard += 1;
      }
      return { matches, error: '' };
    } catch (err) {
      return { matches: [], error: err.message };
    }
  }, [regexPattern, regexFlags, regexText]);

  // ---------- 10. Base64 & URL Codec ----------
  const [codecMode, setCodecMode] = useState('base64');
  const [codecInput, setCodecInput] = useState('DevTracker — Build fast, stay consistent!');
  const [codecOutput, setCodecOutput] = useState('');
  const [codecError, setCodecError] = useState('');
  const runCodec = (direction) => {
    setCodecError('');
    try {
      if (codecMode === 'base64') {
        setCodecOutput(direction === 'encode' ? safeUtf8ToBase64(codecInput) : safeBase64ToUtf8(codecInput));
      } else {
        setCodecOutput(direction === 'encode' ? encodeURIComponent(codecInput) : decodeURIComponent(codecInput));
      }
    } catch {
      setCodecError(`Could not ${direction} input as ${codecMode.toUpperCase()}.`);
    }
  };

  // ---------- 11. UUID & Secrets ----------
  const [uuidCount, setUuidCount] = useState(5);
  const [uuids, setUuids] = useState(() => Array.from({ length: 5 }, () => window.crypto.randomUUID()));
  const [secretLen, setSecretLen] = useState(28);
  const [secretOpts, setSecretOpts] = useState({ upper: true, lower: true, digits: true, symbols: true });
  const [secretVal, setSecretVal] = useState(() => generateCryptoSecret(28));

  // ---------- 12. Color & WCAG Contrast ----------
  const [fgColor, setFgColor] = useState('#0B1528');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const ratio = useMemo(() => contrastRatio(fgColor, bgColor), [fgColor, bgColor]);
  const fgRgb = hexToRgb(fgColor);
  const fgHsl = fgRgb ? rgbToHsl(fgRgb) : null;

  const activeToolMeta = BUILTIN_TOOLS.find((t) => t.id === tool) || BUILTIN_TOOLS[0];

  return (
    <div className="space-y-5 dt-reveal">
      {/* Global Search Bar across BOTH Built-in Tools & AI/Web Tools Directory */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search built-in converters, AI tools, or purpose (e.g. YAML, PDF, image, hash, Cursor, Ollama)..."
            className="w-full rounded-xl input-clean pl-10 pr-10 py-2.5 text-xs sm:text-sm"
          />
          {globalSearch ? (
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* 2-Mode Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('builtin')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              mode === 'builtin'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-600'
            }`}
          >
            <Wrench className="h-4 w-4 shrink-0" />
            <span>Built-in Interactive Tools ({matchedBuiltinTools.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('directory')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              mode === 'directory'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-600'
            }`}
          >
            <Globe className="h-4 w-4 shrink-0" />
            <span>AI &amp; Web Tools Directory ({directoryGlobalMatchCount})</span>
          </button>
        </div>
      </div>

      {/* === MODE 1: 12 BUILT-IN INTERACTIVE TOOLS === */}
      {mode === 'builtin' ? (
        <div className="space-y-4">
          {matchedBuiltinTools.length === 0 ? (
            <div className="rounded-2xl card-clean p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                No built-in tool matched “{globalSearch}”
              </p>
              {directoryGlobalMatchCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setMode('directory')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  View {directoryGlobalMatchCount} matches in AI &amp; Web Tools
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {/* Tool Selector Ribbon */}
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap rounded-2xl border border-slate-200 bg-white p-1.5">
                {matchedBuiltinTools.map((t) => {
                  const Icon = t.icon;
                  const active = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTool(t.id)}
                      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer transition-all ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tool Description & Purpose Banner */}
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900">{activeToolMeta.description}</p>
                  <p className="text-slate-600">
                    <strong className="text-blue-700">Purpose:</strong> {activeToolMeta.purpose}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-white border border-blue-200 px-2.5 py-1 font-mono-code text-[11px] font-semibold text-blue-700 self-start sm:self-center">
                  100% Local
                </span>
              </div>

              {/* 1. JSON Formatter */}
              {tool === 'json' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      JSON Formatter &amp; Validator
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleFormatJson(2)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Format
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFormatJson(0)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 cursor-pointer"
                      >
                        <Minimize2 className="h-3.5 w-3.5" /> Minify
                      </button>
                      <CopyBtn value={jsonInput} />
                    </div>
                  </div>
                  {jsonError ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-mono-code text-rose-700">
                      {jsonError}
                    </div>
                  ) : null}
                  <textarea
                    rows={11}
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    spellCheck={false}
                    className="w-full rounded-xl bg-[#0f172a] text-slate-100 border border-slate-800 p-4 font-mono-code text-xs leading-relaxed focus:outline-none focus:border-blue-500"
                  />
                </div>
              ) : null}

              {/* 2. Data Converter (JSON / YAML / CSV / QueryString) */}
              {tool === 'data-convert' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-700">From</span>
                      <select
                        value={convFrom}
                        onChange={(e) => setConvFrom(e.target.value)}
                        className="rounded-xl input-clean px-3 py-1.5 font-semibold uppercase"
                      >
                        <option value="json">JSON</option>
                        <option value="yaml">YAML</option>
                        <option value="csv">CSV</option>
                        <option value="query">Query String</option>
                      </select>
                      <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-semibold text-slate-700">To</span>
                      <select
                        value={convTo}
                        onChange={(e) => setConvTo(e.target.value)}
                        className="rounded-xl input-clean px-3 py-1.5 font-semibold uppercase"
                      >
                        <option value="yaml">YAML</option>
                        <option value="json">JSON</option>
                        <option value="csv">CSV</option>
                        <option value="query">Query String</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDataConvert}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        Convert
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConvFrom(convTo);
                          setConvTo(convFrom);
                          if (convOutput) {
                            setConvInput(convOutput);
                            setConvOutput('');
                          }
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 cursor-pointer"
                      >
                        Swap
                      </button>
                    </div>
                  </div>

                  {convError ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 font-mono-code">
                      {convError}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 uppercase">Input ({convFrom})</span>
                      <textarea
                        rows={10}
                        value={convInput}
                        onChange={(e) => setConvInput(e.target.value)}
                        spellCheck={false}
                        className="w-full rounded-xl input-clean p-3.5 font-mono-code text-xs leading-relaxed"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 uppercase">Output ({convTo})</span>
                        <CopyBtn value={convOutput} />
                      </div>
                      <textarea
                        rows={10}
                        readOnly
                        value={convOutput}
                        placeholder="Converted output will appear here..."
                        className="w-full rounded-xl bg-[#0f172a] text-emerald-300 border border-slate-800 p-3.5 font-mono-code text-xs leading-relaxed"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* 3. Number Base, Storage Size & CSS Units */}
              {tool === 'units' ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 dt-reveal">
                  {/* Number Base */}
                  <div className="rounded-2xl card-clean p-5 space-y-3">
                    <h3 className="font-display text-sm font-bold text-slate-900">Number Base Converter</h3>
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-600">Decimal (Base 10)</span>
                      <input
                        type="text"
                        value={baseDec}
                        onChange={(e) => setBaseDec(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full rounded-xl input-clean px-3 py-2 font-mono-code"
                      />
                    </label>
                    {[
                      { label: 'Binary (2)', value: parsedInt !== null ? parsedInt.toString(2) : '—' },
                      { label: 'Octal (8)', value: parsedInt !== null ? parsedInt.toString(8) : '—' },
                      { label: 'Hex (16)', value: parsedInt !== null ? `0x${parsedInt.toString(16).toUpperCase()}` : '—' },
                    ].map((row) => (
                      <div key={row.label} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">{row.label}</span>
                        <span className="font-mono-code font-semibold text-slate-900 break-all">{row.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Storage Size */}
                  <div className="rounded-2xl card-clean p-5 space-y-3">
                    <h3 className="font-display text-sm font-bold text-slate-900">Data Storage Converter</h3>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0"
                        value={storageVal}
                        onChange={(e) => setStorageVal(e.target.value)}
                        className="flex-1 min-w-0 rounded-xl input-clean px-3 py-2 text-xs font-mono-code"
                      />
                      <select
                        value={storageUnit}
                        onChange={(e) => setStorageUnit(e.target.value)}
                        className="rounded-xl input-clean px-2.5 py-2 text-xs font-semibold"
                      >
                        {['B', 'KB', 'MB', 'GB', 'TB', 'KiB', 'MiB', 'GiB'].map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                    {[
                      ['Bytes', storageBytes.toLocaleString()],
                      ['KB (10³)', (storageBytes / 1e3).toFixed(2)],
                      ['MB (10⁶)', (storageBytes / 1e6).toFixed(4)],
                      ['GB (10⁹)', (storageBytes / 1e9).toFixed(6)],
                      ['MiB (2²⁰)', (storageBytes / 1024 ** 2).toFixed(4)],
                      ['GiB (2³⁰)', (storageBytes / 1024 ** 3).toFixed(6)],
                    ].map(([label, val]) => (
                      <div key={label} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-500">{label}</span>
                        <span className="font-mono-code font-semibold text-slate-900">{val}</span>
                      </div>
                    ))}
                  </div>

                  {/* CSS Units */}
                  <div className="rounded-2xl card-clean p-5 space-y-3">
                    <h3 className="font-display text-sm font-bold text-slate-900">CSS Unit Converter</h3>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">Pixels (px)</span>
                        <input
                          type="number"
                          value={cssPx}
                          onChange={(e) => setCssPx(e.target.value)}
                          className="w-full rounded-xl input-clean px-3 py-2 font-mono-code"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">Base Root (px)</span>
                        <input
                          type="number"
                          min="1"
                          value={rootPx}
                          onChange={(e) => setRootPx(e.target.value)}
                          className="w-full rounded-xl input-clean px-3 py-2 font-mono-code"
                        />
                      </label>
                    </div>
                    {[
                      ['rem', `${(pxNum / rootNum).toFixed(4)}rem`],
                      ['em', `${(pxNum / rootNum).toFixed(4)}em`],
                      ['pt', `${(pxNum * 0.75).toFixed(2)}pt`],
                      ['%', `${((pxNum / rootNum) * 100).toFixed(1)}%`],
                    ].map(([label, val]) => (
                      <div key={label} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between text-xs">
                        <span className="text-slate-500">{label}</span>
                        <span className="font-mono-code font-semibold text-blue-700">{val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 4. Unix Timestamp Converter */}
              {tool === 'timestamp' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-5 dt-reveal">
                  <div className="rounded-xl bg-[#0f172a] text-sky-300 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-slate-400">Current Unix Epoch: </span>
                      <span className="font-mono-code text-base font-bold text-white">{nowEpoch}</span>
                    </div>
                    <CopyBtn value={String(nowEpoch)} label="Copy Epoch" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-3">
                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-slate-700">Unix Timestamp (seconds or ms)</span>
                        <input
                          type="text"
                          value={epochInput}
                          onChange={(e) => setEpochInput(e.target.value)}
                          className="w-full rounded-xl input-clean px-3.5 py-2.5 font-mono-code"
                        />
                      </label>
                      {epochDate ? (
                        <div className="space-y-2 text-xs">
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex justify-between gap-2">
                            <span className="text-slate-500">ISO-8601</span>
                            <span className="font-mono-code font-semibold text-slate-900">{epochDate.toISOString()}</span>
                          </div>
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex justify-between gap-2">
                            <span className="text-slate-500">Local</span>
                            <span className="font-mono-code font-semibold text-slate-900">{epochDate.toLocaleString()}</span>
                          </div>
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex justify-between gap-2">
                            <span className="text-slate-500">UTC</span>
                            <span className="font-mono-code font-semibold text-slate-900">{epochDate.toUTCString()}</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-rose-600">Enter a valid numeric Unix timestamp.</p>
                      )}
                    </div>

                    <div className="space-y-3">
                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-slate-700">Date &amp; Time → Epoch</span>
                        <input
                          type="datetime-local"
                          value={dateInput}
                          onChange={(e) => setDateInput(e.target.value)}
                          className="w-full rounded-xl input-clean px-3.5 py-2.5 font-mono-code"
                        />
                      </label>
                      {dateInput ? (
                        <div className="space-y-2 text-xs">
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                            <span className="text-slate-500">Seconds</span>
                            <span className="font-mono-code font-bold text-blue-700">
                              {Math.floor(new Date(dateInput).getTime() / 1000)}
                            </span>
                          </div>
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                            <span className="text-slate-500">Milliseconds</span>
                            <span className="font-mono-code font-bold text-blue-700">
                              {new Date(dateInput).getTime()}
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* 5. Web Crypto Hash Generator */}
              {tool === 'hash' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Hash Generator &amp; Verifier
                    </h3>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map((alg) => (
                        <button
                          key={alg}
                          type="button"
                          onClick={() => setHashAlgo(alg)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                            hashAlgo === alg ? 'bg-blue-600 text-white' : 'text-slate-600'
                          }`}
                        >
                          {alg}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={hashInput}
                    onChange={(e) => setHashInput(e.target.value)}
                    placeholder="Enter text to hash..."
                    className="w-full rounded-xl input-clean p-3.5 font-mono-code text-xs"
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">{hashAlgo} Digest (hex)</span>
                      <CopyBtn value={hashValue} />
                    </div>
                    <div className="rounded-xl bg-[#0f172a] text-emerald-300 p-4 font-mono-code text-xs break-all">
                      {hashValue}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={hashCompare}
                      onChange={(e) => setHashCompare(e.target.value)}
                      placeholder="Optional: paste expected hash to verify exact match..."
                      className="w-full rounded-xl input-clean px-3.5 py-2 font-mono-code text-xs"
                    />
                    {hashCompare.trim() ? (
                      <p
                        className={`text-xs font-semibold ${
                          hashCompare.trim().toLowerCase() === hashValue.toLowerCase()
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {hashCompare.trim().toLowerCase() === hashValue.toLowerCase()
                          ? 'Match verified — digests are identical.'
                          : 'Mismatch — digests do not match.'}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* 6. Markdown <-> HTML */}
              {tool === 'markdown' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {[
                        { id: 'md2html', label: 'Markdown → HTML' },
                        { id: 'html2md', label: 'HTML → Markdown' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMdMode(m.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            mdMode === m.id ? 'bg-blue-600 text-white' : 'text-slate-600'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <CopyBtn value={mdOutput} label="Copy Output" />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <textarea
                      rows={11}
                      value={mdInput}
                      onChange={(e) => setMdInput(e.target.value)}
                      spellCheck={false}
                      className="w-full rounded-xl input-clean p-3.5 font-mono-code text-xs leading-relaxed"
                    />
                    <pre className="rounded-xl bg-[#0f172a] text-sky-300 border border-slate-800 p-4 font-mono-code text-xs overflow-auto max-h-72 m-0 whitespace-pre-wrap">
                      {mdOutput}
                    </pre>
                  </div>

                  {mdMode === 'md2html' ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Rendered Preview
                      </p>
                      <div
                        className="text-sm text-slate-800 space-y-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-blue-500 [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 [&_a]:text-blue-600 [&_a]:underline [&_code]:font-mono-code [&_code]:bg-slate-200/70 [&_code]:px-1 [&_code]:rounded"
                        dangerouslySetInnerHTML={{ __html: mdOutput }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 7. Text & Code Diff */}
              {tool === 'diff' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Line-by-Line Diff Checker
                    </h3>
                    <div className="flex items-center gap-2 font-mono-code font-semibold">
                      <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700">
                        +{diffResult.added} added
                      </span>
                      <span className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-rose-700">
                        -{diffResult.removed} removed
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <textarea
                      rows={6}
                      value={diffBefore}
                      onChange={(e) => setDiffBefore(e.target.value)}
                      placeholder="Original text..."
                      spellCheck={false}
                      className="rounded-xl input-clean p-3 font-mono-code text-xs"
                    />
                    <textarea
                      rows={6}
                      value={diffAfter}
                      onChange={(e) => setDiffAfter(e.target.value)}
                      placeholder="Modified text..."
                      spellCheck={false}
                      className="rounded-xl input-clean p-3 font-mono-code text-xs"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto font-mono-code text-xs">
                    {diffResult.rows.map((r, idx) => (
                      <div
                        key={idx}
                        className={`px-3 py-1 whitespace-pre flex gap-3 ${
                          r.type === 'add'
                            ? 'bg-emerald-50 text-emerald-800'
                            : r.type === 'remove'
                            ? 'bg-rose-50 text-rose-800'
                            : 'text-slate-600'
                        }`}
                      >
                        <span className="w-4 shrink-0 select-none font-bold">
                          {r.type === 'add' ? '+' : r.type === 'remove' ? '-' : ' '}
                        </span>
                        <span>{r.line || ' '}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 8. JWT Inspector */}
              {tool === 'jwt' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <textarea
                    rows={4}
                    value={jwtInput}
                    onChange={(e) => setJwtInput(e.target.value)}
                    spellCheck={false}
                    placeholder="Paste a JWT token (eyJhbGciOi...) to inspect header & payload..."
                    className="w-full rounded-xl input-clean p-3.5 font-mono-code text-xs"
                  />
                  {jwtResult?.error ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                      {jwtResult.error}
                    </div>
                  ) : jwtResult ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {jwtResult.expMs ? (
                          <span
                            className={`rounded-lg px-2.5 py-1 font-semibold border ${
                              jwtResult.isExpired
                                ? 'bg-rose-50 border-rose-200 text-rose-700'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            }`}
                          >
                            {jwtResult.isExpired ? 'Expired' : 'Active'} · Exp:{' '}
                            {new Date(jwtResult.expMs).toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <pre className="rounded-xl bg-[#0f172a] text-sky-300 p-4 font-mono-code text-xs overflow-auto max-h-64 m-0">
                          {JSON.stringify(jwtResult.header, null, 2)}
                        </pre>
                        <pre className="rounded-xl bg-[#0f172a] text-emerald-300 p-4 font-mono-code text-xs overflow-auto max-h-64 m-0">
                          {JSON.stringify(jwtResult.payload, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 9. Regex Tester */}
              {tool === 'regex' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <label className="sm:col-span-9 space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Pattern</span>
                      <input
                        type="text"
                        value={regexPattern}
                        onChange={(e) => setRegexPattern(e.target.value)}
                        className="w-full rounded-xl input-clean px-3.5 py-2 font-mono-code text-xs"
                      />
                    </label>
                    <label className="sm:col-span-3 space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Flags</span>
                      <input
                        type="text"
                        value={regexFlags}
                        onChange={(e) => setRegexFlags(e.target.value.replace(/[^gimsuy]/g, ''))}
                        className="w-full rounded-xl input-clean px-3.5 py-2 font-mono-code text-xs"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    value={regexText}
                    onChange={(e) => setRegexText(e.target.value)}
                    className="w-full rounded-xl input-clean p-3 font-mono-code text-xs"
                  />
                  {regexResult.error ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 font-mono-code">
                      {regexResult.error}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {regexResult.matches.map((m, idx) => (
                        <span
                          key={`${m.index}-${idx}`}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono-code text-xs text-blue-800"
                        >
                          {m.text}
                          <span className="ml-1.5 text-[10px] text-slate-500">@{m.index}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* 10. Base64 & URL Codec */}
              {tool === 'codec' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4 dt-reveal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {['base64', 'url'].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setCodecMode(m);
                            setCodecError('');
                          }}
                          className={`rounded-lg px-3 py-1 text-xs font-semibold uppercase cursor-pointer ${
                            codecMode === m ? 'bg-blue-600 text-white' : 'text-slate-600'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <CopyBtn value={codecOutput} />
                  </div>
                  <textarea
                    rows={4}
                    value={codecInput}
                    onChange={(e) => setCodecInput(e.target.value)}
                    className="w-full rounded-xl input-clean p-3.5 font-mono-code text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => runCodec('encode')}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      Encode {codecMode.toUpperCase()}
                    </button>
                    <button
                      type="button"
                      onClick={() => runCodec('decode')}
                      className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      Decode {codecMode.toUpperCase()}
                    </button>
                  </div>
                  {codecError ? <p className="text-xs text-rose-600">{codecError}</p> : null}
                  <textarea
                    rows={4}
                    readOnly
                    value={codecOutput}
                    className="w-full rounded-xl bg-[#0f172a] text-emerald-300 border border-slate-800 p-3.5 font-mono-code text-xs"
                  />
                </div>
              ) : null}

              {/* 11. UUID & Secrets */}
              {tool === 'uuid' ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 dt-reveal">
                  <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900">UUID v4 Generator</h3>
                      <div className="flex items-center gap-2">
                        <select
                          value={uuidCount}
                          onChange={(e) => setUuidCount(Number(e.target.value))}
                          className="rounded-lg input-clean px-2.5 py-1 text-xs font-mono-code"
                        >
                          {[1, 5, 10, 20].map((n) => (
                            <option key={n} value={n}>{n} UUID{n > 1 ? 's' : ''}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setUuids(Array.from({ length: uuidCount }, () => window.crypto.randomUUID()))}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Generate
                        </button>
                      </div>
                    </div>
                    <pre className="rounded-xl bg-[#0f172a] text-sky-300 p-4 font-mono-code text-xs overflow-auto max-h-60 m-0">
                      {uuids.join('\n')}
                    </pre>
                    <div className="flex justify-end"><CopyBtn value={uuids.join('\n')} label="Copy All" /></div>
                  </div>
                  <div className="rounded-2xl card-clean p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900">Crypto Secret</h3>
                      <button
                        type="button"
                        onClick={() => setSecretVal(generateCryptoSecret(secretLen, secretOpts))}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> New Secret
                      </button>
                    </div>
                    <div className="rounded-xl bg-[#0f172a] text-emerald-300 p-4 font-mono-code text-sm break-all">
                      {secretVal}
                    </div>
                    <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
                      <span>Length: {secretLen}</span>
                      <input
                        type="range"
                        min={12}
                        max={64}
                        value={secretLen}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setSecretLen(next);
                          setSecretVal(generateCryptoSecret(next, secretOpts));
                        }}
                        className="w-40 accent-blue-600"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {[
                        ['upper', 'A-Z'],
                        ['lower', 'a-z'],
                        ['digits', '0-9'],
                        ['symbols', '!@#$'],
                      ].map(([id, label]) => (
                        <label key={id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-code cursor-pointer">
                          <input
                            type="checkbox"
                            checked={secretOpts[id]}
                            onChange={(e) => {
                              const next = { ...secretOpts, [id]: e.target.checked };
                              setSecretOpts(next);
                              setSecretVal(generateCryptoSecret(secretLen, next));
                            }}
                            className="accent-blue-600"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    <div className="flex justify-end"><CopyBtn value={secretVal} /></div>
                  </div>
                </div>
              ) : null}

              {/* 12. Color & WCAG Contrast */}
              {tool === 'color' ? (
                <div className="rounded-2xl card-clean p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-5 dt-reveal">
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1.5">
                        <span className="font-semibold text-slate-700">Foreground</span>
                        <div className="flex items-center gap-2 rounded-xl input-clean px-2.5 py-1.5">
                          <input type="color" value={hexToRgb(fgColor) ? fgColor : '#0B1528'} onChange={(e) => setFgColor(e.target.value)} className="h-7 w-7 cursor-pointer bg-transparent border-0" />
                          <input type="text" value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="w-full bg-transparent font-mono-code uppercase focus:outline-none" />
                        </div>
                      </label>
                      <label className="space-y-1.5">
                        <span className="font-semibold text-slate-700">Background</span>
                        <div className="flex items-center gap-2 rounded-xl input-clean px-2.5 py-1.5">
                          <input type="color" value={hexToRgb(bgColor) ? bgColor : '#FFFFFF'} onChange={(e) => setBgColor(e.target.value)} className="h-7 w-7 cursor-pointer bg-transparent border-0" />
                          <input type="text" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-full bg-transparent font-mono-code uppercase focus:outline-none" />
                        </div>
                      </label>
                    </div>
                    {fgRgb && fgHsl ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                          <span className="font-mono-code">rgb({fgRgb.r}, {fgRgb.g}, {fgRgb.b})</span>
                          <CopyBtn value={`rgb(${fgRgb.r}, ${fgRgb.g}, ${fgRgb.b})`} />
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                          <span className="font-mono-code">hsl({fgHsl.h}, {fgHsl.s}%, {fgHsl.l}%)</span>
                          <CopyBtn value={`hsl(${fgHsl.h}, ${fgHsl.s}%, ${fgHsl.l}%)`} />
                        </div>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono-code font-bold text-slate-900">
                        Ratio {ratio.toFixed(2)}:1
                      </span>
                      <span className={`rounded-lg px-2.5 py-1.5 font-semibold border ${ratio >= 4.5 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                        AA {ratio >= 4.5 ? 'PASS' : 'FAIL'}
                      </span>
                      <span className={`rounded-lg px-2.5 py-1.5 font-semibold border ${ratio >= 7 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                        AAA {ratio >= 7 ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-6 flex flex-col justify-center gap-2" style={{ backgroundColor: bgColor, color: fgColor }}>
                    <p className="font-display text-2xl font-bold">Live Contrast Preview</p>
                    <p className="text-sm leading-relaxed">
                      Clean developer UIs maintain at least 4.5:1 contrast for body text and 3:1 for headings.
                    </p>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : (
        /* === MODE 2: AI, CONVERSION & LIVE NEW TOOLS DIRECTORY === */
        <div className="space-y-4 dt-reveal">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap max-w-full">
              {TOOL_DIRECTORY_CATEGORIES.map((cat) => {
                const active = dirCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDirCategory(cat)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={liveLoading}
              onClick={() => void loadLiveDirectory({ refresh: true })}
              className="self-start sm:self-auto shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${liveLoading ? 'animate-spin' : ''}`} />
              <span>{liveLoading ? 'Syncing Live...' : 'Refresh New AI Tools'}</span>
            </button>
          </div>

          {liveError ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              {liveError} — Showing curated directory tools.
            </div>
          ) : liveFetchedAt ? (
            <p className="text-[11px] text-slate-500">
              Showing {CURATED_DEV_TOOLS.length} curated modern tools + {liveTools.length} live trending releases from GitHub &amp; Show HN.
            </p>
          ) : null}

          {matchedDirectoryTools.length === 0 ? (
            <div className="rounded-2xl card-clean p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No tools matched your search</p>
              <p className="text-xs text-slate-500">
                Try clearing the category filter or searching another keyword like AI, PDF, SVG, or API.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {matchedDirectoryTools.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group rounded-2xl card-interactive p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                        {item.name}
                      </h3>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold border ${
                          item.isLiveNew
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {item.isLiveNew ? 'Live New' : item.pricing}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700">
                        {item.category}
                      </span>
                      {item.source ? (
                        <span className="text-slate-500 font-mono-code">
                          {item.source}
                          {item.stars > 0 ? ` · ${item.stars.toLocaleString()}` : ''}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>

                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-2 leading-snug">
                      <strong className="font-semibold text-blue-700">Best for:</strong> {item.purpose}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap gap-1 overflow-hidden max-h-5">
                      {(item.tags || []).slice(0, 3).map((tag) => (
                        <span key={tag} className="font-mono-code text-[10px] text-slate-400">
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-600 shrink-0">
                      Open <ExternalLink className="h-3 w-3" />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
