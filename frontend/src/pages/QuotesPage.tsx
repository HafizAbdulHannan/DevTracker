import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Volume2,
} from 'lucide-react';
import { AUTHENTIC_QUOTES, fetchLiveInternetQuote } from '../data/quotes';
import { useTracker } from '../context/TrackerContext';
import { QuoteItem } from '../types';
import { speakText } from '../utils/roastEngine';

const CATEGORIES = [
  'All',
  'Urdu Poetry',
  'Coding',
  'Consistency',
  'Discipline',
  'Stoicism',
  'Motivation',
] as const;

export function QuotesPage() {
  const { workspace, toggleSaveQuote, addCustomQuote, pushToast } = useTracker();

  const [langFilter, setLangFilter] = useState<'all' | 'bilingual' | 'ur' | 'en' | 'saved'>('all');
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');
  const [showTranslations, setShowTranslations] = useState(true);
  const [fetchingLive, setFetchingLive] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newText, setNewText] = useState('');
  const [newUrdu, setNewUrdu] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState<QuoteItem['category']>('Motivation');

  const allQuotes = useMemo(
    () => [...workspace.customQuotes, ...AUTHENTIC_QUOTES],
    [workspace.customQuotes]
  );

  const savedSet = useMemo(() => new Set(workspace.savedQuoteIds), [workspace.savedQuoteIds]);

  const filteredQuotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allQuotes.filter((item) => {
      if (langFilter === 'saved' && !savedSet.has(item.id)) return false;
      if (langFilter === 'bilingual' && item.language !== 'bilingual') return false;
      if (langFilter === 'ur' && !item.urduText && item.language !== 'ur') return false;
      if (langFilter === 'en' && item.language !== 'en') return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.text} ${item.urduText ?? ''} ${item.author} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allQuotes, langFilter, categoryFilter, search, savedSet]);

  const handleFetchLive = async () => {
    setFetchingLive(true);
    const live = await fetchLiveInternetQuote();
    setFetchingLive(false);
    if (live) {
      addCustomQuote(live);
      pushToast({ title: 'Fetched live quote', description: `By ${live.author}`, tone: 'success' });
    } else {
      pushToast({
        title: 'Using verified archive',
        description: 'Live API unreachable right now.',
        tone: 'info',
      });
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim() && !newUrdu.trim()) return;
    addCustomQuote({
      id: `custom-${Date.now()}`,
      text: newText.trim() || newUrdu.trim(),
      urduText: newUrdu.trim() || undefined,
      englishTranslation: newUrdu.trim() && newText.trim() ? newText.trim() : undefined,
      author: newAuthor.trim() || 'Personal Collection',
      language: newUrdu.trim() && newText.trim() ? 'bilingual' : newUrdu.trim() ? 'ur' : 'en',
      category: newCategory,
      source: 'verified-archive',
      verifiedNote: 'Personal collection',
    });
    setNewText('');
    setNewUrdu('');
    setNewAuthor('');
    setShowAddForm(false);
    pushToast({ title: 'Quote saved', tone: 'success' });
  };

  const handleCopyQuote = async (q: QuoteItem) => {
    const content = q.urduText
      ? `${q.urduText}\n\n"${q.englishTranslation ?? q.text}"\n— ${q.author}`
      : `"${q.text}" — ${q.author}`;
    try {
      await navigator.clipboard.writeText(content);
      pushToast({ title: 'Quote copied', tone: 'success' });
    } catch {
      pushToast({ title: 'Copy failed', tone: 'danger' });
    }
  };

  const handleDownloadQuoteCard = (q: QuoteItem) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clean White & Blue Export Card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 1200, 14);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 44, 1128, 548);

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 20px "Space Grotesk", sans-serif';
    ctx.fillText('DEVTRACKER · AUTHENTIC WISDOM', 80, 110);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    const quoteLine = `"${q.englishTranslation ?? q.text}"`;
    const words = quoteLine.split(' ');
    let line = '';
    let y = 215;
    for (const word of words) {
      const test = `${line}${word} `;
      if (ctx.measureText(test).width > 1030 && line) {
        ctx.fillText(line.trim(), 80, y);
        line = `${word} `;
        y += 52;
      } else {
        line = test;
      }
    }
    if (line.trim()) ctx.fillText(line.trim(), 80, y);

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 24px "Space Grotesk", sans-serif';
    ctx.fillText(`— ${q.author}`, 80, Math.min(485, y + 68));

    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText('DevTracker · Developed by Hafiz Abdul Hannan · Built in Pakistan', 80, 550);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `devtracker-quote-${q.id}.png`;
    a.click();
    pushToast({ title: 'Quote card exported', description: 'Saved clean 1200×630 PNG.', tone: 'success' });
  };

  const spotlightUrdu = AUTHENTIC_QUOTES[0];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            Authentic English &amp; Urdu Quotes
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Verified classical Urdu poetry in Nastaliq script paired with live internet quotes and
            shareable PNG cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleFetchLive}
            disabled={fetchingLive}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fetchingLive ? 'animate-spin' : ''}`} />
            {fetchingLive ? 'Fetching...' : 'Fetch Live Quote'}
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-raised cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-brand" /> Add Quote
          </button>
        </div>
      </div>

      {/* Featured Bilingual Banner */}
      <div className="rounded-3xl card-clean p-7 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-3">
          <span className="inline-flex rounded-full bg-brand-soft border border-brand px-3 py-1 text-xs font-semibold text-brand">
            Featured Urdu &amp; English Wisdom
          </span>
          <p className="text-base text-ink-secondary leading-relaxed">
            “{spotlightUrdu.englishTranslation}”
          </p>
          <p className="text-xs font-semibold text-ink">
            — {spotlightUrdu.author}{' '}
            <span className="font-normal text-ink-muted">({spotlightUrdu.verifiedNote})</span>
          </p>
        </div>
        <div className="lg:col-span-5 rounded-2xl bg-brand-soft border border-brand p-6">
          <p className="font-urdu text-right text-xl sm:text-2xl text-ink whitespace-pre-line">
            {spotlightUrdu.urduText}
          </p>
        </div>
      </div>

      {showAddForm ? (
        <form onSubmit={handleAddCustom} className="rounded-2xl card-clean p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-ink">Save Custom Quote</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              rows={2}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="English quote or translation..."
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink"
            />
            <textarea
              rows={2}
              dir="rtl"
              value={newUrdu}
              onChange={(e) => setNewUrdu(e.target.value)}
              placeholder="یہاں اُردو شعر یا قول لکھیں..."
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink font-urdu"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              required
              value={newAuthor}
              onChange={(e) => setNewAuthor(e.target.value)}
              placeholder="Author / Poet"
              className="flex-1 min-w-[200px] rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as QuoteItem['category'])}
              className="rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      ) : null}

      {/* Filter & Search */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'bilingual', label: 'Bilingual' },
                { id: 'ur', label: 'Urdu (اُردو)' },
                { id: 'en', label: 'English' },
                { id: 'saved', label: `Saved (${workspace.savedQuoteIds.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLangFilter(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border cursor-pointer ${
                  langFilter === tab.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-surface border-subtle text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={showTranslations}
                onChange={(e) => setShowTranslations(e.target.checked)}
                className="accent-blue-600"
              />
              Show translations
            </label>
            <div className="relative min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search author or keyword..."
                className="w-full rounded-xl border border-subtle bg-surface pl-9 pr-3 py-1.5 text-xs text-ink"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border ${
                categoryFilter === cat
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-subtle bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Quotes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredQuotes.map((q) => {
          const isSaved = savedSet.has(q.id);
          return (
            <article
              key={q.id}
              className="rounded-2xl card-clean p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="rounded-md bg-brand-soft px-2 py-0.5 font-medium text-brand">
                    {q.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-ink-muted">
                    {q.source === 'live-internet' ? (
                      <>
                        <Globe className="h-3 w-3 text-brand" /> Live
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-brand" /> Verified
                      </>
                    )}
                  </span>
                </div>

                {q.urduText ? (
                  <p className="font-urdu text-right text-lg text-ink whitespace-pre-line">
                    {q.urduText}
                  </p>
                ) : null}

                {!q.urduText || showTranslations ? (
                  <p
                    className={`${
                      q.urduText
                        ? 'text-xs text-ink-secondary italic border-t border-subtle pt-3'
                        : 'text-sm font-medium text-ink'
                    } leading-relaxed`}
                  >
                    “{q.englishTranslation ?? q.text}”
                  </p>
                ) : null}
              </div>

              <div className="space-y-3 pt-3 border-t border-subtle">
                <p className="text-xs font-semibold text-ink">— {q.author}</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => speakText(`${q.englishTranslation ?? q.text} — ${q.author}`)}
                      className="rounded-lg p-1.5 bg-surface-raised text-ink-secondary hover:text-brand cursor-pointer"
                      title="Read aloud"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyQuote(q)}
                      className="rounded-lg p-1.5 bg-surface-raised text-ink-secondary hover:text-ink cursor-pointer"
                      title="Copy"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadQuoteCard(q)}
                      className="rounded-lg p-1.5 bg-surface-raised text-ink-secondary hover:text-brand cursor-pointer"
                      title="Download PNG Card"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSaveQuote(q.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer border ${
                      isSaved
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-subtle bg-surface-raised text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} />
                    {isSaved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
