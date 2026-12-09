import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BarChart3,
  CalendarClock,
  Flame,
  Languages,
  ListChecks,
  Play,
  ShieldBan,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { AUTHENTIC_QUOTES } from '../data/quotes';
import { speakText, stopSpeaking } from '../utils/roastEngine';

const SAMPLE_ROASTS = [
  'Seven minutes on DSA Drills out of 45 planned? Even npm install takes more commitment than that. Start a clean 25-minute timer right now.',
  'Four minutes logged on Unit Tests while shipping new features? Let’s fix that gap before production teaches us the hard way.',
];

export function LandingPage() {
  const { isAuthenticated, switchAccount } = useAuth();
  const { metrics, pushToast } = useTracker();
  const navigate = useNavigate();

  const [previewTab, setPreviewTab] = useState<'audit' | 'roast' | 'quotes'>('audit');
  const [speakingDemo, setSpeakingDemo] = useState(false);
  const [roastIdx, setRoastIdx] = useState(0);
  const [quoteLang, setQuoteLang] = useState<'ur' | 'en'>('ur');
  const [audience, setAudience] = useState<'dev' | 'everyone'>('dev');

  const sampleUrdu = AUTHENTIC_QUOTES[0];
  const sampleEnglish = AUTHENTIC_QUOTES.find((q) => q.id === 'en-clear-1') ?? AUTHENTIC_QUOTES[10];

  const handleInstantDemo = () => {
    switchAccount('usr-hannan-01');
    pushToast({
      title: 'Demo workspace ready',
      description: 'Signed in as Hafiz Abdul Hannan.',
      tone: 'success',
    });
    navigate('/dashboard');
  };

  const handleHeroRoast = () => {
    if (speakingDemo) {
      stopSpeaking();
      setSpeakingDemo(false);
      return;
    }
    const line = SAMPLE_ROASTS[roastIdx % SAMPLE_ROASTS.length];
    setRoastIdx((prev) => prev + 1);
    const ok = speakText(line, {
      rate: 1.03,
      onStart: () => setSpeakingDemo(true),
      onEnd: () => setSpeakingDemo(false),
      onError: () => setSpeakingDemo(false),
    });
    if (!ok) {
      pushToast({ title: 'Voice preview', description: line, tone: 'info' });
    }
  };

  return (
    <div className="bg-canvas">
      {/* SERENE HERO SECTION */}
      <section className="bg-hero-calm border-b border-subtle">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-20 pb-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="space-y-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-brand bg-brand-soft px-4 py-1.5 text-xs font-semibold text-brand">
              Consistency, Habits &amp; Developer Focus
            </span>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.08] text-ink max-w-3xl mx-auto">
              Stay consistent with honest time, calm structure, and zero guesswork.
            </h1>

            <p className="text-base sm:text-lg text-ink-secondary max-w-2xl mx-auto leading-relaxed">
              DevTracker helps developers and everyday builders track real time spent per task,
              build or remove daily habits, hear AI voice roasts on weak stats, and draw daily
              focus from authentic English &amp; Urdu wisdom.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm"
                >
                  Open my dashboard
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleInstantDemo}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" /> Try live demo
                  </button>
                  <Link
                    to="/auth?mode=signup"
                    className="inline-flex items-center gap-2 rounded-xl border border-strong bg-surface px-6 py-3 text-sm font-semibold text-ink hover:bg-surface-raised transition-colors"
                  >
                    Create free account
                  </Link>
                </>
              )}
            </div>
          </motion.div>

          {/* SINGLE CALM TABBED INTERACTIVE PREVIEW */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: 'easeOut' }}
            className="mt-14 max-w-3xl mx-auto text-left"
          >
            <div className="rounded-3xl card-clean overflow-hidden">
              {/* Calm Tab Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-surface-raised/60 px-5 py-3.5">
                <div className="inline-flex items-center gap-1 rounded-xl bg-surface border border-subtle p-1">
                  {(
                    [
                      { id: 'audit', label: 'Consistency & Time' },
                      { id: 'roast', label: 'AI Voice Roaster' },
                      { id: 'quotes', label: 'English & Urdu Quotes' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewTab(t.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        previewTab === t.id
                          ? 'bg-blue-600 text-white'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono-code text-xs text-ink-muted">
                  Interactive preview
                </span>
              </div>

              {/* Tab Body */}
              <div className="p-6 sm:p-8 min-h-[210px] flex items-center">
                {previewTab === 'audit' ? (
                  <div className="w-full grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                    <div className="sm:col-span-5 flex items-center gap-4">
                      <div className="relative h-20 w-20 shrink-0">
                        <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
                          <circle
                            cx="40"
                            cy="40"
                            r="33"
                            stroke="var(--border-subtle)"
                            strokeWidth="7"
                            fill="none"
                          />
                          <circle
                            cx="40"
                            cy="40"
                            r="33"
                            stroke="var(--brand)"
                            strokeWidth="7"
                            strokeLinecap="round"
                            fill="none"
                            strokeDasharray={`${Math.round((metrics.overallScore / 100) * 207.3)} 207.3`}
                          />
                        </svg>
                        <span className="absolute inset-0 flex items-center justify-center font-mono-code text-base font-bold text-ink">
                          {metrics.overallScore}%
                        </span>
                      </div>
                      <div>
                        <p className="text-xs text-ink-muted">Consistency Grade</p>
                        <p className="font-display text-2xl font-bold text-brand">
                          Grade {metrics.grade}
                        </p>
                        <p className="text-xs text-ink-secondary mt-0.5">
                          {metrics.currentStreakDays}-day active streak
                        </p>
                      </div>
                    </div>

                    <div className="sm:col-span-7 rounded-2xl bg-surface-raised border border-subtle p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink">Honest time spotlight</span>
                        <span className="font-mono-code font-semibold text-rose-600 dark:text-rose-400">
                          Only 7m / 45m spent
                        </span>
                      </div>
                      <p className="text-sm font-medium text-ink">
                        DSA &amp; Algorithm Drills (Trees + DP)
                      </p>
                      <div className="h-2 w-full rounded-full bg-surface overflow-hidden border border-subtle">
                        <div className="h-full w-[16%] rounded-full bg-blue-600" />
                      </div>
                      <p className="text-xs text-ink-muted">
                        DevTracker highlights exactly which tasks received too little time.
                      </p>
                    </div>
                  </div>
                ) : null}

                {previewTab === 'roast' ? (
                  <div className="w-full space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-brand">
                        Speaking AI Stat Roaster — Live Browser Voice
                      </span>
                      <button
                        type="button"
                        onClick={handleHeroRoast}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        {speakingDemo ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5" /> Stop voice
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" /> Play sample roast
                          </>
                        )}
                      </button>
                    </div>
                    <p className="font-display text-lg text-ink leading-relaxed">
                      “{SAMPLE_ROASTS[(roastIdx === 0 ? 0 : roastIdx - 1) % SAMPLE_ROASTS.length]}”
                    </p>
                    {speakingDemo ? (
                      <div className="flex items-end gap-1 h-4">
                        {Array.from({ length: 18 }).map((_, i) => (
                          <span
                            key={i}
                            className="w-1 rounded-full bg-blue-600 animate-voice-bar"
                            style={{
                              height: `${35 + ((i * 29) % 65)}%`,
                              animationDelay: `${i * 0.06}s`,
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {previewTab === 'quotes' ? (
                  <div className="w-full space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-brand">
                        Authentic Verified Wisdom
                      </span>
                      <div className="inline-flex rounded-lg border border-subtle bg-surface-raised p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setQuoteLang('ur')}
                          className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                            quoteLang === 'ur' ? 'bg-blue-600 text-white' : 'text-ink-muted'
                          }`}
                        >
                          اُردو
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuoteLang('en')}
                          className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                            quoteLang === 'en' ? 'bg-blue-600 text-white' : 'text-ink-muted'
                          }`}
                        >
                          English
                        </button>
                      </div>
                    </div>

                    {quoteLang === 'ur' ? (
                      <div className="space-y-2">
                        <p className="font-urdu text-right text-xl text-ink whitespace-pre-line">
                          {sampleUrdu.urduText}
                        </p>
                        <p className="text-xs text-ink-muted">— {sampleUrdu.author}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="font-display text-xl text-ink leading-relaxed">
                          “{sampleEnglish.text}”
                        </p>
                        <p className="text-xs text-ink-muted">— {sampleEnglish.author}</p>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SPACIOUS FEATURE OVERVIEW */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
        <div className="max-w-xl space-y-3 mb-14">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            Every tool you need, organized with restraint.
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            No noisy dashboards or clutter. Open only the module you need and let your daily logs
            automatically update your consistency score and analytics.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              to: '/routines',
              icon: ListChecks,
              title: 'Daily Routine & Time Audit',
              desc: 'Run a live stopwatch per task and see exactly where you spent fewer minutes than planned.',
            },
            {
              to: '/habits',
              icon: ShieldBan,
              title: 'Habit Maker & Remover',
              desc: 'Build positive daily cues toward 21/66-day goals, and break bad habits with an urge rescue timer.',
            },
            {
              to: '/scheduler',
              icon: CalendarClock,
              title: 'Scheduler & Reminders',
              desc: 'Plan weekly deep-work blocks and arm recurring reminders with calm audio chimes.',
            },
            {
              to: '/roaster',
              icon: Flame,
              title: 'AI Voice Roaster',
              desc: 'Hear personalized spoken critiques across 4 personas based on your actual live stats.',
            },
            {
              to: '/quotes',
              icon: Languages,
              title: 'English & Urdu Quotes',
              desc: 'Read authentic Iqbal, Ghalib, Faiz, and Stoic quotes, fetch live quotes, and export PNG cards.',
            },
            {
              to: '/analytics',
              icon: BarChart3,
              title: 'Visual Analytics & Heatmap',
              desc: 'Track 30-day consistency curves, planned vs actual time charts, and a 16-week heatmap.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group rounded-2xl card-clean p-7 space-y-4 hover:border-blue-300 dark:hover:border-blue-500/40 transition-colors"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold text-ink group-hover:text-brand transition-colors">
                  {item.title}
                </h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{item.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* DEVELOPER LAB & AUDIENCE TOGGLE */}
      <section className="border-y border-subtle bg-surface">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-24 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
                Crafted for developers, effortless for everyone.
              </h2>
              <p className="text-base text-ink-secondary">
                Whether you write MERN applications all day or simply want calmer daily structure,
                DevTracker adapts cleanly to your workflow.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-subtle bg-surface-raised p-1 self-start">
              <button
                type="button"
                onClick={() => setAudience('dev')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  audience === 'dev' ? 'bg-blue-600 text-white' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                For Developers
              </button>
              <button
                type="button"
                onClick={() => setAudience('everyone')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  audience === 'everyone'
                    ? 'bg-blue-600 text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                For Everyone
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {(audience === 'dev'
              ? [
                  {
                    title: 'Interactive CLI & Ctrl+K',
                    body: 'Add tasks, inspect consistency status, pull Urdu quotes, or fire a voice roast right from the built-in terminal.',
                  },
                  {
                    title: 'Focus Soundscapes & Pomodoro',
                    body: 'Mix live procedural Brown Noise, Rain, Warm Synth, and 40Hz focus waves while auto-logging deep-work sprints.',
                  },
                  {
                    title: 'Rubber Duck Debugger & Trophy Card',
                    body: 'Talk out tricky bugs with a speaking debugger, log root causes in your Code Journal, and export a GitHub Trophy PNG.',
                  },
                ]
              : [
                  {
                    title: 'Multi-Account Vault',
                    body: 'Create separate accounts, switch profiles in one click, deactivate when taking a break, or delete permanently anytime.',
                  },
                  {
                    title: 'Gentle & Honest Accountability',
                    body: 'Combine quiet scheduled reminders and inspiring English/Urdu quotes with optional coaching or humorous voice roasts.',
                  },
                  {
                    title: 'Clear Visual Progress',
                    body: 'Watch daily check-ins automatically build clean consistency grades and readable charts with zero manual spreadsheets.',
                  },
                ]
            ).map((card) => (
              <div key={card.title} className="space-y-2.5">
                <h3 className="font-display text-lg font-bold text-ink">{card.title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{card.body}</p>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <Link
              to="/dev-lab"
              className="inline-flex items-center gap-2 rounded-xl border border-brand bg-brand-soft px-5 py-2.5 text-sm font-semibold text-brand hover:opacity-90 transition-opacity"
            >
              <Terminal className="h-4 w-4" /> Explore the Developer Lab
            </Link>
          </div>
        </div>
      </section>

      {/* MINIMALIST CLOSING CTA */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 pt-24 pb-8 text-center space-y-6">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
          Start tracking your real consistency today.
        </h2>
        <p className="text-base text-ink-secondary max-w-xl mx-auto">
          Try the pre-loaded demo workspace right now or create your own clean profile in seconds.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleInstantDemo}
            className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Try live demo
          </button>
          <Link
            to="/auth?mode=signup"
            className="rounded-xl border border-strong bg-surface px-6 py-3 text-sm font-semibold text-ink hover:bg-surface-raised transition-colors"
          >
            Create free account
          </Link>
        </div>
      </section>
    </div>
  );
}
