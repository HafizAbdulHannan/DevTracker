import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { fetchDeveloperNews } from '../services/api.js';

const TOPICS = [
  'All',
  'Programming',
  'AI & ML',
  'GPUs & Hardware',
  'Laptops & PCs',
  'Mobile Phones',
  'Tablets',
  'Tech & Cloud',
];

const FALLBACK_SOURCES = [
  'All',
  'Hacker News',
  'Dev.to',
  "Tom's Hardware",
  'Notebookcheck',
  'GSMArena',
  'Android Authority',
  '9to5Mac',
  'The Verge',
  'TechCrunch',
  'Ars Technica',
];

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

export function DeveloperNews() {
  const [topic, setTopic] = useState('All');
  const [source, setSource] = useState('All');
  const [search, setSearch] = useState('');
  const [articles, setArticles] = useState([]);
  const [availableSources, setAvailableSources] = useState(FALLBACK_SOURCES);
  const [topicCounts, setTopicCounts] = useState({});
  const [fetchedAt, setFetchedAt] = useState('');
  const [warning, setWarning] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNews = useCallback(
    async ({ refresh = false } = {}) => {
      setLoading(true);
      setError('');
      setWarning('');
      try {
        const res = await fetchDeveloperNews({ topic, source, q: search, refresh });
        setArticles(Array.isArray(res.articles) ? res.articles : []);
        if (Array.isArray(res.availableSources) && res.availableSources.length > 1) {
          setAvailableSources(res.availableSources);
        }
        if (res.topicCounts) setTopicCounts(res.topicCounts);
        setFetchedAt(res.fetchedAt || '');
        if (res.warning) setWarning(res.warning);
      } catch (err) {
        setError(err.message || 'Could not load developer news right now.');
      } finally {
        setLoading(false);
      }
    },
    [topic, source, search]
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadNews();
    }, search ? 260 : 0);
    return () => window.clearTimeout(id);
  }, [loadNews, search]);

  return (
    <div className="space-y-5 dt-reveal">
      {/* Controls */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search live tech, GPU, laptop, phone, tablet & programming news..."
              className="w-full rounded-xl input-clean pl-9 pr-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              aria-label="Filter news source"
              className="rounded-xl input-clean px-3 py-2 text-xs font-medium text-slate-800 max-w-[165px]"
            >
              {availableSources.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Sources' : s}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadNews({ refresh: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap max-w-full">
            {TOPICS.map((t) => {
              const active = topic === t;
              const cnt = topicCounts[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
                  }`}
                >
                  {t}
                  {typeof cnt === 'number' && cnt > 0 ? ` (${cnt})` : ''}
                </button>
              );
            })}
          </div>

          {fetchedAt ? (
            <span className="text-[11px] text-slate-500 font-mono-code shrink-0">
              Updated {timeAgo(fetchedAt)}
            </span>
          ) : null}
        </div>
      </div>

      {error || warning ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{error || warning}</span>
          <button
            type="button"
            onClick={() => void loadNews({ refresh: true })}
            className="rounded-lg bg-white border border-rose-200 px-2.5 py-1 font-semibold hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Feed Grid */}
      {loading && articles.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading developer news">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="rounded-2xl card-clean overflow-hidden">
              <div className="h-36 dt-skeleton" />
              <div className="p-4 space-y-2.5">
                <div className="h-3.5 w-28 rounded dt-skeleton" />
                <div className="h-5 w-full rounded dt-skeleton" />
                <div className="h-3.5 w-2/3 rounded dt-skeleton" />
              </div>
            </div>
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-2xl card-clean p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-800">No stories match this filter</p>
          <p className="text-xs text-slate-500">
            Try switching to All topics or hit Refresh to fetch fresh headlines.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.map((art) => (
            <a
              key={art.id}
              href={art.url}
              target="_blank"
              rel="noreferrer noopener"
              className="group rounded-2xl card-interactive overflow-hidden flex flex-col justify-between"
            >
              <div>
                {art.thumbnail ? (
                  <div className="aspect-[16/9] w-full bg-slate-100 overflow-hidden">
                    <img
                      src={art.thumbnail}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.parentElement.style.display = 'none';
                      }}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                ) : null}

                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700">
                        {art.source}
                      </span>
                      <span className="text-slate-500 font-medium">{art.topic}</span>
                    </div>
                    <span className="font-mono-code text-slate-400">{timeAgo(art.publishedAt)}</span>
                  </div>

                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 leading-snug line-clamp-3 transition-colors">
                    {art.title}
                  </h3>

                  {art.summary ? (
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {art.summary}
                    </p>
                  ) : null}

                  {Array.isArray(art.tags) && art.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {art.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-code text-[10px] text-slate-600"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="px-4 sm:px-5 pb-4 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex flex-wrap items-center gap-3 font-mono-code min-w-0 truncate">
                  {art.points > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp className="h-3 w-3 text-blue-600" /> {art.points}
                    </span>
                  ) : null}
                  {art.commentsCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3 w-3 text-slate-400" /> {art.commentsCount}
                    </span>
                  ) : null}
                  {art.readingMinutes ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" /> {art.readingMinutes}m
                    </span>
                  ) : null}
                  {!art.points && !art.commentsCount && !art.readingMinutes && art.author ? (
                    <span className="truncate font-sans">{art.author}</span>
                  ) : null}
                </div>

                <span className="inline-flex items-center gap-1 font-semibold text-blue-600 shrink-0">
                  Read <ExternalLink className="h-3 w-3" />
                </span>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
