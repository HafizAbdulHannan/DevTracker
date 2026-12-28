import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Monitor,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  Terminal,
  Video,
  X,
} from 'lucide-react';
import { DEVELOPER_TIPS, TIP_SCOPES } from '../data/developerTips.js';
import { fetchLiveVideoTips } from '../services/api.js';

const SAVED_TIPS_KEY = 'devtracker_saved_tips_v1';

const FORMAT_TABS = [
  { id: 'all', label: 'All Tips' },
  { id: 'videos', label: 'Video Tips (Live)' },
  { id: 'guides', label: 'Code & Device Guides' },
  { id: 'articles', label: 'Internet Articles' },
];

function readSavedTips() {
  try {
    const raw = window.localStorage.getItem(SAVED_TIPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function timeAgo(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec)) return '';
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function mapScopeToVideoKey(scope) {
  if (scope === 'Coding & Languages') return 'Coding';
  if (scope === 'PC Tips') return 'PC';
  if (scope === 'Mobile Tips') return 'Mobile';
  if (scope === 'Tablet Tips') return 'Tablet';
  return 'All';
}

function ScopeIcon({ scope, className = 'h-3.5 w-3.5' }) {
  if (scope === 'PC' || scope === 'PC Tips') return <Monitor className={className} />;
  if (scope === 'Mobile' || scope === 'Mobile Tips') return <Smartphone className={className} />;
  if (scope === 'Tablet' || scope === 'Tablet Tips') return <Tablet className={className} />;
  return <Terminal className={className} />;
}

export function DeveloperTips() {
  const [format, setFormat] = useState('all'); // 'all' | 'videos' | 'guides' | 'articles'
  const [scope, setScope] = useState('All');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState(() => readSavedTips());
  const [copiedId, setCopiedId] = useState('');

  // Live YouTube Video Tips & Dev.to Internet Articles
  const [videos, setVideos] = useState([]);
  const [liveArticles, setLiveArticles] = useState([]);
  const [fetchedAt, setFetchedAt] = useState('');
  const [loadingLive, setLoadingLive] = useState(true);
  const [liveError, setLiveError] = useState('');
  const [playingVideo, setPlayingVideo] = useState(null);

  const loadLiveFeeds = useCallback(async ({ refresh = false } = {}) => {
    setLoadingLive(true);
    setLiveError('');
    try {
      const res = await fetchLiveVideoTips({ refresh });
      setVideos(Array.isArray(res.videos) ? res.videos : []);
      setLiveArticles(Array.isArray(res.liveArticles) ? res.liveArticles : []);
      setFetchedAt(res.fetchedAt || '');
    } catch (err) {
      setLiveError(err.message || 'Could not load live video tips right now.');
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveFeeds();
  }, [loadLiveFeeds]);

  // Escape key closes video modal
  useEffect(() => {
    if (!playingVideo) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setPlayingVideo(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playingVideo]);

  // Reset sub-category when switching main scope
  useEffect(() => {
    setCategory('All');
  }, [scope]);

  const toggleSave = (id) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(SAVED_TIPS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1400);
    } catch {
      // ignore
    }
  };

  const availableSubCategories = useMemo(() => {
    const filtered =
      scope === 'All' ? DEVELOPER_TIPS : DEVELOPER_TIPS.filter((t) => t.scope === scope);
    return ['All', ...new Set(filtered.map((t) => t.category))];
  }, [scope]);

  const q = search.trim().toLowerCase();

  const visibleTips = useMemo(() => {
    return DEVELOPER_TIPS.filter((tip) => {
      if (savedOnly && !savedIds.includes(tip.id)) return false;
      if (scope !== 'All' && tip.scope !== scope) return false;
      if (category !== 'All' && tip.category !== category) return false;
      if (q) {
        const hay = `${tip.title} ${tip.scope} ${tip.category} ${tip.summary} ${tip.takeaway} ${tip.goodCode || ''} ${tip.shortcut || ''} ${(tip.steps || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scope, category, q, savedOnly, savedIds]);

  const visibleVideos = useMemo(() => {
    const videoScopeKey = mapScopeToVideoKey(scope);
    return videos.filter((vid) => {
      if (savedOnly && !savedIds.includes(vid.id)) return false;
      if (videoScopeKey !== 'All' && vid.scope !== videoScopeKey) return false;
      if (q && !`${vid.title} ${vid.channel} ${vid.scope} ${vid.summary || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [videos, scope, q, savedOnly, savedIds]);

  const visibleArticles = useMemo(() => {
    if (savedOnly) return liveArticles.filter((a) => savedIds.includes(a.id));
    if (scope !== 'All' && scope !== 'Coding & Languages') return [];
    if (!q) return liveArticles;
    return liveArticles.filter((a) =>
      `${a.title} ${a.author} ${a.description} ${(a.tags || []).join(' ')}`.toLowerCase().includes(q)
    );
  }, [liveArticles, scope, q, savedOnly, savedIds]);

  const showVideos = format === 'all' || format === 'videos';
  const showGuides = format === 'all' || format === 'guides';
  const showArticles = format === 'all' || format === 'articles';

  return (
    <div className="space-y-6 dt-reveal">
      {/* Unified Search, Format & Scope Toolbar */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search videos & tips (Python, Rust, Go, Docker, Windows, Android, iPad)..."
              className="w-full rounded-xl input-clean pl-9 pr-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                savedOnly
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${savedOnly ? 'fill-current' : ''}`} />
              <span>Saved ({savedIds.length})</span>
            </button>

            <button
              type="button"
              disabled={loadingLive}
              onClick={() => void loadLiveFeeds({ refresh: true })}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
              <span className="hidden min-[420px]:inline">Refresh Live</span>
            </button>
          </div>
        </div>

        {/* Format Switcher */}
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap border-b border-slate-100 pb-3">
          {FORMAT_TABS.map((tab) => {
            const active = format === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormat(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          {fetchedAt ? (
            <span className="ml-auto text-[11px] font-mono-code text-slate-400 shrink-0 hidden md:inline">
              Live feed {timeAgo(fetchedAt)}
            </span>
          ) : null}
        </div>

        {/* Device / Topic Scope Pills */}
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap">
          {TIP_SCOPES.map((sc) => {
            const active = scope === sc;
            return (
              <button
                key={sc}
                type="button"
                onClick={() => setScope(sc)}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-50 border border-blue-300 text-blue-700'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-200'
                }`}
              >
                {sc !== 'All' ? <ScopeIcon scope={sc} className="h-3.5 w-3.5" /> : null}
                <span>{sc}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-Language / OS Filter Pills */}
        {showGuides && availableSubCategories.length > 2 ? (
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap pt-1">
            {availableSubCategories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {liveError && showVideos ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          {liveError} — Offline coding, PC, mobile, and tablet guides below remain available.
        </div>
      ) : null}

      {/* === LIVE VIDEO TIPS SECTION === */}
      {showVideos ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 inline-flex items-center gap-2">
              <Video className="h-4.5 w-4.5 text-blue-600" />
              <span>Live Video Tips &amp; Tricks ({visibleVideos.length})</span>
            </h2>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Auto-updated from coding, PC, mobile &amp; tablet creators
            </span>
          </div>

          {loadingLive && videos.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="rounded-2xl card-clean overflow-hidden">
                  <div className="aspect-video dt-skeleton" />
                  <div className="p-4 space-y-2">
                    <div className="h-4 w-full rounded dt-skeleton" />
                    <div className="h-3 w-1/2 rounded dt-skeleton" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleVideos.length === 0 ? (
            <div className="rounded-2xl card-clean p-8 text-center text-xs text-slate-500">
              No live videos matched this filter. Try switching to All or clearing search.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(format === 'all' ? visibleVideos.slice(0, 9) : visibleVideos).map((vid) => {
                const isSaved = savedIds.includes(vid.id);
                return (
                  <article
                    key={vid.id}
                    className="group rounded-2xl card-interactive overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setPlayingVideo(vid)}
                        className="relative block w-full aspect-video bg-slate-900 overflow-hidden cursor-pointer text-left"
                        aria-label={`Play video: ${vid.title}`}
                      >
                        <img
                          src={vid.thumbnail}
                          alt={vid.title}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute inset-0 bg-slate-950/25 group-hover:bg-slate-950/40 transition-colors flex items-center justify-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/95 text-white shadow-lg group-hover:scale-110 transition-transform">
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          </span>
                        </span>
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                          <ScopeIcon scope={vid.scope} className="h-3 w-3" />
                          {vid.scope}
                        </span>
                      </button>

                      <div className="p-4 space-y-1.5">
                        <h3 className="font-display text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">
                          {vid.title}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {vid.channel} · <span className="font-mono-code">{timeAgo(vid.publishedAt)}</span>
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPlayingVideo(vid)}
                        className="font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Watch In-App
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSave(vid.id)}
                          aria-label={isSaved ? 'Remove bookmark' : 'Save video'}
                          className={`rounded-lg p-1 cursor-pointer ${
                            isSaved ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:text-blue-600'
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                        <a
                          href={vid.watchUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="rounded-lg p-1 text-slate-400 hover:text-blue-600"
                          title="Open on YouTube"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {format === 'all' && visibleVideos.length > 9 ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setFormat('videos')}
                className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                Show all {visibleVideos.length} live video tips
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* === LIVE INTERNET CODING TIP ARTICLES === */}
      {showArticles && visibleArticles.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
            Trending Internet Coding Tips ({visibleArticles.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(format === 'all' ? visibleArticles.slice(0, 6) : visibleArticles).map((art) => (
              <a
                key={art.id}
                href={art.url}
                target="_blank"
                rel="noreferrer noopener"
                className="group rounded-2xl card-interactive p-4 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700">
                      Dev.to Live
                    </span>
                    <span className="font-mono-code">{art.readingMinutes}m read</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 group-hover:text-blue-600 leading-snug line-clamp-2">
                    {art.title}
                  </h3>
                  {art.description ? (
                    <p className="text-xs text-slate-600 line-clamp-2">{art.description}</p>
                  ) : null}
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">{art.author}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-blue-600 shrink-0">
                    Read <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {/* === CODE, LANGUAGE, PC, MOBILE & TABLET PRACTICAL GUIDES === */}
      {showGuides ? (
        <section className="space-y-3">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
            Languages, PC, Mobile &amp; Tablet Guides ({visibleTips.length})
          </h2>

          {visibleTips.length === 0 ? (
            <div className="rounded-2xl card-clean p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-800">No matching guides</p>
              <p className="text-xs text-slate-500">Clear your filter or bookmark a tip to save it here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleTips.map((tip) => {
                const isSaved = savedIds.includes(tip.id);
                const copyValue = tip.goodCode || tip.shortcut || (tip.steps || []).join('\n');
                const isCopied = copiedId === tip.id;

                return (
                  <article
                    key={tip.id}
                    className="rounded-2xl card-interactive p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700">
                            <ScopeIcon scope={tip.scope} className="h-3 w-3" />
                            {tip.category}
                          </span>
                          <span className="text-slate-500 font-medium">{tip.difficulty}</span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopy(tip.id, copyValue)}
                            title="Copy pattern or shortcut"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dt-check-pop" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSave(tip.id)}
                            title={isSaved ? 'Remove bookmark' : 'Save tip'}
                            className={`rounded-lg p-1.5 cursor-pointer transition-colors ${
                              isSaved
                                ? 'text-blue-600 bg-blue-50'
                                : 'text-slate-500 hover:bg-blue-50 hover:text-blue-600'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {tip.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{tip.summary}</p>

                      {tip.badCode && tip.goodCode ? (
                        <div className="space-y-2 pt-1">
                          <pre className="rounded-xl bg-rose-50/70 border border-rose-200/80 px-3 py-2 font-mono-code text-[11px] text-rose-800 overflow-x-auto m-0">
                            {`// Avoid\n${tip.badCode}`}
                          </pre>
                          <pre className="rounded-xl bg-[#0f172a] border border-slate-800 px-3 py-2.5 font-mono-code text-[11px] text-emerald-300 overflow-x-auto m-0">
                            {`// Prefer\n${tip.goodCode}`}
                          </pre>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-1">
                          {tip.shortcut ? (
                            <div className="rounded-xl bg-[#0f172a] text-sky-300 px-3 py-2 font-mono-code text-[11px] overflow-x-auto">
                              {tip.shortcut}
                            </div>
                          ) : null}
                          {Array.isArray(tip.steps) ? (
                            <ul className="space-y-1.5 pl-4 list-disc text-xs text-slate-700 leading-relaxed">
                              {tip.steps.map((step) => (
                                <li key={step}>{step}</li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                      <strong className="font-semibold text-slate-700">Takeaway:</strong> {tip.takeaway}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* === LIGHTWEIGHT IN-APP VIDEO PLAYER MODAL === */}
      {playingVideo ? (
        <div
          className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPlayingVideo(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={playingVideo.title}
        >
          <div className="dt-modal-in w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 text-white">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">{playingVideo.title}</p>
                <p className="text-[11px] text-slate-400">
                  {playingVideo.channel} · {playingVideo.scope}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={playingVideo.watchUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  YouTube <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setPlayingVideo(null)}
                  aria-label="Close video player"
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            <div className="aspect-video w-full bg-black">
              <iframe
                src={playingVideo.embedUrl}
                title={playingVideo.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
