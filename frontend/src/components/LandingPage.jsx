import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Code2,
  Download,
  ListChecks,
  Moon,
  Newspaper,
  Sparkles,
  Star,
  Sun,
  Wrench,
} from 'lucide-react';
import { DeveloperHub } from './DeveloperHub.jsx';
import { Footer } from './Footer.jsx';
import { fetchPublicReviews } from '../services/api.js';

function getInitialHubTabFromPath() {
  if (typeof window === 'undefined') return 'compiler';
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/tools')) return 'tools';
  if (p.startsWith('/tips')) return 'tips';
  if (p.startsWith('/news')) return 'news';
  return 'compiler';
}

export function LandingPage({
  theme,
  onToggleTheme,
  onOpenAuth,
  notice = '',
  canInstallPwa = false,
  onInstallPwa,
}) {
  const [hubTab, setHubTab] = useState(getInitialHubTabFromPath);
  const [reviewsMeta, setReviewsMeta] = useState({ averageRating: 0, totalReviews: 0, reviews: [] });

  useEffect(() => {
    let active = true;
    fetchPublicReviews()
      .then((res) => {
        if (active && res) {
          setReviewsMeta({
            averageRating: res.averageRating || 0,
            totalReviews: res.totalReviews || 0,
            reviews: Array.isArray(res.reviews) ? res.reviews : [],
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isDark = theme === 'dark';

  const jumpToHub = (tabId) => {
    setHubTab(tabId);
    const target = document.getElementById('free-developer-hub');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 text-slate-900">
      {/* Public SEO-Friendly Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl 2xl:max-w-[1440px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-600/20">
              <svg viewBox="0 0 64 64" fill="none" className="h-full w-full p-1.5" aria-hidden="true">
                <path d="M20 21L11 32L20 43" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M44 21L53 32L44 43" stroke="#BFDBFE" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M23 37L29 30L34 35L42 23" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <span className="font-display text-base sm:text-lg font-bold text-slate-900 block leading-tight">
                Dev<span className="text-blue-600">Tracker</span>
              </span>
              <p className="hidden min-[380px]:block text-[10px] sm:text-[11px] text-slate-500 leading-none mt-0.5">
                An AI-Based Tracker
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-slate-600">
            <button type="button" onClick={() => jumpToHub('compiler')} className="hover:text-blue-600 cursor-pointer">
              Compiler
            </button>
            <button type="button" onClick={() => jumpToHub('tools')} className="hover:text-blue-600 cursor-pointer">
              Free Tools
            </button>
            <button type="button" onClick={() => jumpToHub('tips')} className="hover:text-blue-600 cursor-pointer">
              Video Tips
            </button>
            <button type="button" onClick={() => jumpToHub('news')} className="hover:text-blue-600 cursor-pointer">
              Tech News
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canInstallPwa && onInstallPwa ? (
              <button
                type="button"
                onClick={onInstallPwa}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-blue-400" /> : <Moon className="h-3.5 w-3.5 text-blue-600" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-xs shadow-blue-600/20"
            >
              <span className="hidden min-[400px]:inline">Get Started</span>
              <span className="min-[400px]:hidden">Join</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl 2xl:max-w-[1440px] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-14 space-y-12 sm:space-y-16 min-w-0">
        {notice ? (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
            {notice}
          </div>
        ) : null}

        {/* Hero Section */}
        <section className="text-center max-w-3xl mx-auto space-y-5 sm:space-y-6 dt-reveal">
          <p className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700">
            <Sparkles className="h-3.5 w-3.5" />
            Built strictly on the MERN stack · Free tools open to everyone
          </p>

          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold text-slate-900 leading-[1.08] tracking-tight">
            The AI-Powered Daily OS for{' '}
            <span className="text-blue-600">Consistent Developers</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Track tasks, color-coded schedules, habits, and analytics alongside a bilingual
            Gemini Live Voice companion — plus try our ungated 38-language Code Compiler,
            12 instant converters, AI tools directory, video tips, and live tech news right below.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-sm shadow-blue-600/25"
            >
              <span>Create Free Account</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpToHub('tools')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
            >
              <Wrench className="h-4 w-4 text-blue-600" />
              <span>Try Free Tools Now</span>
            </button>
          </div>
        </section>

        {/* Core Product Pillars */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 dt-stagger">
          {[
            {
              icon: ListChecks,
              title: 'Tasks, Schedules & Habits',
              desc: 'Timer focus blocks, 6-day daily routine grid, color-coded timetables with .ics / Google Calendar export, and Adopt/Lose streaks.',
            },
            {
              icon: Bot,
              title: 'Gemini Live Voice Coach',
              desc: 'Speak in real time in Urdu or English with natural pauses, strict language lock, Puck-narrated daily quotes, and fair daily quotas.',
            },
            {
              icon: Code2,
              title: '38-Language Live Compiler',
              desc: 'Instant React, Angular, Vue, HTML/CSS/JS previews plus cloud execution for Python, Go, Rust, Java, C/C++, C#, and SQL.',
            },
            {
              icon: BarChart3,
              title: 'Scores, Analytics & Push',
              desc: 'Four scoped analytics dashboards, printable PDF reports, background Web Push, and SMTP email reminders even when closed.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-2xl card-clean p-5 space-y-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  {card.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Live Ungated Interactive Developer Hub (SEO + Instant Value) */}
        <section id="free-developer-hub" className="scroll-mt-20 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Try the Developer Hub — No Signup Needed
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Run code, convert JSON/YAML/CSV/hashes, browse AI tools, watch video tips, and read live tech news.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer shrink-0"
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>Sign up to save snippets &amp; track tasks</span>
            </button>
          </div>

          <DeveloperHub
            initialTab={hubTab}
            isAuthenticated={false}
            rememberDrafts
            onRequestAuth={onOpenAuth}
          />
        </section>

        {/* Live Public Community Reviews (Only shown when real reviews exist) */}
        {reviewsMeta.totalReviews > 0 ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Community Reviews
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real ratings submitted by DevTracker users.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-slate-900">
                <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
                <span className="font-mono-code">{reviewsMeta.averageRating.toFixed(1)}/5</span>
                <span className="text-slate-500">({reviewsMeta.totalReviews})</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {reviewsMeta.reviews.map((rev) => (
                <article key={rev.id} className="rounded-2xl card-clean p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">{rev.authorName}</span>
                    <span className="inline-flex items-center gap-0.5 font-mono-code font-semibold text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {rev.rating}/5
                    </span>
                  </div>
                  {rev.subject ? (
                    <p className="text-xs font-semibold text-blue-700">{rev.subject}</p>
                  ) : null}
                  <p className="text-xs text-slate-600 leading-relaxed">{rev.message}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <Footer
        onOpenInfo={() => onOpenAuth('login')}
        onOpenSettings={() => onOpenAuth('login')}
      />
    </div>
  );
}
