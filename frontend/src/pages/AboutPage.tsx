import { Link } from 'react-router-dom';
import { Code2, Cpu, Globe2, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { DevTrackerLogo } from '../components/brand/DevTrackerLogo';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-14">
      {/* Intro */}
      <section className="space-y-5">
        <DevTrackerLogo size="lg" />
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink leading-tight max-w-3xl">
          Crafted for developers who measure progress by honest commits, not empty checklists.
        </h1>
        <p className="text-base text-ink-secondary leading-relaxed max-w-2xl">
          DevTracker started from a simple realization: most productivity apps feel like corporate
          spreadsheets or forgettable sticky notes. They politely congratulate you even when you
          spent only four minutes on your hardest task. DevTracker flips the script—pairing sharp
          telemetry, habit psychology, cultural Urdu &amp; English wisdom, and a brutally funny
          speaking AI roaster to keep you actually consistent.
        </p>
      </section>

      {/* Creator & Built in Pakistan Banner */}
        <section className="rounded-3xl card-clean p-7 sm:p-9 grid grid-cols-1 md:grid-cols-12 gap-6 items-center border-t-4 border-t-blue-600">
          <div className="md:col-span-8 space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                Built in Pakistan
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
                Developed by Hafiz Abdul Hannan
              </h2>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Engineered with care as a full MERN-stack vision—starting with a calm, local-first
                React + TypeScript frontend experience that works instantaneously today, with clean
                service layers prepared for Express, MongoDB, JWT sessions, and cloud sync.
              </p>
          </div>
            <div className="md:col-span-4 rounded-2xl border border-subtle bg-surface-raised p-5 space-y-2.5 text-xs">
              <p className="font-semibold text-ink">MERN Architecture Stack</p>
              <ul className="space-y-1.5 text-ink-secondary font-mono-code">
                <li>• MongoDB — Schemas &amp; Analytics</li>
                <li>• Express.js — REST API Layer</li>
                <li>• React 19 + TS — Precision UI</li>
                <li>• Node.js — Scheduler &amp; AI Hooks</li>
              </ul>
            </div>
        </section>

        {/* Core Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              icon: Cpu,
              title: 'Honest Time Telemetry',
              desc: 'We call out the gap between intended minutes and actual minutes so your consistency grade reflects truth.',
            },
            {
              icon: Sparkles,
              title: 'Culture Meets Engineering',
              desc: 'Authentic Nastaliq Urdu poetry from Iqbal, Ghalib, and Faiz sits beside Stoic philosophy and computer science classics.',
            },
            {
              icon: ShieldCheck,
              title: 'Respectful Account Ownership',
              desc: 'Switch accounts seamlessly, pause via Deactivate without losing history, export JSON anytime, or delete forever.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-2xl border border-subtle bg-surface p-6 space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Roadmap */}
        <section className="rounded-3xl border border-subtle bg-surface p-7 space-y-5">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-sky-400" />
            <h2 className="font-display text-2xl font-bold text-ink">Roadmap: Frontend-First to Full MERN</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-5 space-y-2">
              <p className="font-semibold text-emerald-400 flex items-center gap-2">
                <Code2 className="h-4 w-4" /> Phase 1 (Live Now) — Complete Frontend OS
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Multi-account auth vault, live task timers, Habit Maker &amp; Remover, Scheduler &amp;
                Chime Reminders, Web Speech AI Roaster, Live + Verified English/Urdu Quotes, Recharts
                Analytics, Interactive CLI, Focus Synth, Rubber Duck Debugger, and PNG Card Exporters.
              </p>
            </div>
            <div className="rounded-2xl border border-sky-500/30 bg-sky-500/8 p-5 space-y-2">
              <p className="font-semibold text-sky-400 flex items-center gap-2">
                <Globe2 className="h-4 w-4" /> Phase 2 (Next) — Express + MongoDB Sync
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Encrypted JWT authentication, MongoDB Atlas persistence, real-time GitHub commit
                webhooks, server-side LLM roast customization, and push notifications across devices.
              </p>
            </div>
          </div>
          <div className="pt-2">
            <Link
              to="/dashboard"
              className="inline-flex rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Explore DevTracker Workspace
            </Link>
          </div>
        </section>
    </div>
  );
}
