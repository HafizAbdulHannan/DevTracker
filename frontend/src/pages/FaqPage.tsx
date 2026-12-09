import { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
  category: 'Core Features' | 'AI & Quotes' | 'Accounts & Privacy' | 'MERN Stack';
}

const FAQ_DATA: FaqItem[] = [
  {
    category: 'Core Features',
    q: 'How is my Consistency Rating (0–100 & S-to-F grade) calculated?',
    a: 'Your score blends four live signals: 35% Daily Task Completion, 25% Time Honesty (actual logged minutes vs target minutes), 25% Habit Maker check-ins, and 15% Habit Remover clean days. That means checking boxes without logging honest time cannot fake an S-tier grade.',
  },
  {
    category: 'Core Features',
    q: 'How does DevTracker catch tasks where I barely spent any time?',
    a: 'Every task carries a target minute budget and an actual logged timer. Any unfinished task sitting under 45% of its target time automatically surfaces in your Dashboard Time Audit banner and gets called out directly by the AI Voice Roaster.',
  },
  {
    category: 'Core Features',
    q: 'What is the difference between Habit Maker and Habit Remover?',
    a: 'Habit Maker builds positive atomic loops (Cue -> Action -> Reward) toward 21-day and 66-day milestones. Habit Remover breaks destructive loops (like doomscrolling or 2 AM unplanned debugging) with clean-day streaks, healthy replacement protocols, an instant "I’m Tempted" rescue prompt, and honest slip logging.',
  },
  {
    category: 'AI & Quotes',
    q: 'How does the Speaking AI Roaster talk aloud without needing a paid voice API?',
    a: 'DevTracker uses your browser’s built-in Web Speech Synthesis engine combined with our stat-aware roast generator. It reads your real-time consistency grade, unfinished count, and exact lowest-time task aloud in four selectable personas (Senior Dev, Desi Uncle, Tech Lead, and Tough Coach).',
  },
  {
    category: 'AI & Quotes',
    q: 'Are the English and Urdu quotes authentic?',
    a: 'Yes. Every quote in our built-in bilingual archive is verified with real attribution—including classical Urdu verses by Allama Muhammad Iqbal, Mirza Ghalib, Faiz Ahmed Faiz, and Quaid-e-Azam rendered in genuine Noto Nastaliq Urdu script, alongside live internet quote fetching via CORS-safe public APIs.',
  },
  {
    category: 'Accounts & Privacy',
    q: 'What happens when I Deactivate my account vs Permanently Delete it?',
    a: 'Deactivating pauses your profile and signs you out immediately while safely preserving your workspace data so you can reactivate anytime on sign-in. Permanent deletion requires typing your exact username and irreversibly purges both your account and workspace records.',
  },
  {
    category: 'Accounts & Privacy',
    q: 'Can I log in on another account or manage multiple profiles?',
    a: 'Yes! Open the Account Menu in the top-right header or visit /auth?mode=switch to switch instantly between saved accounts, add a brand-new account, or reactivate paused accounts—each with its own completely isolated workspace.',
  },
  {
    category: 'MERN Stack',
    q: 'Is DevTracker ready to connect to a MongoDB + Express backend?',
    a: 'Yes. The frontend is cleanly structured with versioned local persistence and a dedicated API config boundary (src/services/apiConfig.ts), making the Express + MongoDB backend integration a straightforward next phase.',
  },
];

export function FaqPage() {
  const [query, setQuery] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQ_DATA;
    return FAQ_DATA.filter(
      (item) =>
        item.q.toLowerCase().includes(q) ||
        item.a.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 space-y-8">
      <div className="space-y-3">
        <h1 className="font-display text-4xl font-bold text-ink">Frequently Asked Questions</h1>
        <p className="text-sm sm:text-base text-ink-secondary">
          Clear answers about consistency grading, AI voice roasting, Urdu &amp; English quotes,
          account lifecycle controls, and developer tools.
        </p>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions (e.g. deactivate, Urdu quotes, roaster, timer)..."
          className="w-full rounded-2xl border border-subtle bg-surface pl-11 pr-4 py-3 text-sm text-ink placeholder:text-ink-muted focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div className="space-y-3">
        {filtered.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className="rounded-2xl border border-subtle bg-surface overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer hover:bg-surface-raised/60 transition-colors"
              >
                <div>
                  <span className="text-[11px] font-semibold text-sky-400">{item.category}</span>
                  <p className="font-display text-base font-semibold text-ink mt-0.5">{item.q}</p>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-ink-muted shrink-0 transition-transform ${
                    isOpen ? 'rotate-180 text-sky-400' : ''
                  }`}
                />
              </button>
              {isOpen ? (
                <div className="px-5 pb-5 pt-1 text-sm text-ink-secondary leading-relaxed border-t border-subtle">
                  {item.a}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
