import { Link } from 'react-router-dom';
import { FileText, Shield } from 'lucide-react';

export function TermsPage() {
  const sections = [
    {
      id: 'acceptance',
      title: '1. Acceptance of Terms',
      body: 'By creating an account, accessing, or using DevTracker ("the Platform"), you agree to these Terms and Conditions. DevTracker is designed for personal productivity, software engineering workflows, habit building, and educational tracking.',
    },
    {
      id: 'accounts',
      title: '2. Accounts, Switching, Deactivation & Deletion',
      body: 'You are responsible for safeguarding credentials associated with your DevTracker profiles. You may switch between multiple accounts, temporarily deactivate an account (pausing access while preserving stored history), or permanently delete an account at any time from Account Center. Permanent deletion immediately removes local workspace data and cannot be undone.',
    },
    {
      id: 'ai-roaster',
      title: '3. AI Voice Roaster & Humor Disclaimer',
      body: 'The Speaking AI Stat Roaster generates playful, sarcastic, and motivational commentary strictly based on your self-tracked metrics. You control persona selection, roast intensity (Mild, Savage, Nuclear), and audio playback at all times, and may switch to Motivational mode whenever you prefer.',
    },
    {
      id: 'quotes',
      title: '4. Quotes & Cultural Attribution',
      body: 'DevTracker curates classical English and Urdu literary quotations with attribution to their original authors for educational and inspirational use. Live internet quotes fetched from third-party APIs remain the responsibility of their upstream providers.',
    },
    {
      id: 'ip',
      title: '5. Intellectual Property & Ownership',
      body: 'All DevTracker branding, interface systems, and software code are copyright © 2026 DevTracker, developed by Hafiz Abdul Hannan in Pakistan. You retain full ownership of all tasks, journals, snippets, and analytics records you create inside your workspace.',
    },
    {
      id: 'liability',
      title: '6. Availability & Limitation of Liability',
      body: 'DevTracker is provided "as is" without warranties of uninterrupted uptime. Always use the built-in JSON Export feature before clearing browser storage during the frontend-first stage.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 space-y-10">
      <div className="space-y-3 border-b border-subtle pb-8">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
          <FileText className="h-4 w-4" /> Legal Documentation
        </span>
        <h1 className="font-display text-4xl font-bold text-ink">Terms &amp; Conditions</h1>
        <p className="text-xs text-ink-muted">Effective Date: December 9, 2026 • DevTracker Platform</p>
      </div>

      <div className="space-y-8">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="space-y-2.5">
            <h2 className="font-display text-xl font-bold text-ink">{s.title}</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="rounded-2xl border border-subtle bg-surface p-5 text-xs text-ink-secondary flex flex-wrap items-center justify-between gap-3">
        <span>Questions regarding these Terms?</span>
        <Link to="/contact" className="font-semibold text-sky-400 hover:text-sky-300">
          Contact DevTracker Support
        </Link>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const sections = [
    {
      id: 'local-first',
      title: '1. Local-First Storage Architecture',
      body: 'During the Frontend-First release of DevTracker, your account profiles, daily routines, habit streaks, schedules, reminders, roast history, and code journal entries are stored directly in your browser’s localStorage under versioned DevTracker keys. Nothing is silently transmitted to advertising networks or third-party trackers.',
    },
    {
      id: 'speech-audio',
      title: '2. Voice Synthesis & Web Audio Privacy',
      body: 'The Speaking AI Roaster and Rubber Duck Debugger run locally via your browser’s Web Speech API (speechSynthesis). Focus soundscapes and reminder chimes are synthesized procedurally via Web Audio API with zero external audio tracking.',
    },
    {
      id: 'external-quotes',
      title: '3. Optional Live Internet Quote Fetches',
      body: 'When you explicitly click "Fetch Live Quote" inside the Quotes Studio, your browser makes a direct anonymous request to a public quote API to retrieve a new verified English quote. No personal profile fields or task data are ever sent with that request.',
    },
    {
      id: 'control',
      title: '4. Your Data Rights: Export, Deactivate, or Delete',
      body: 'Inside Account Center you can export your entire workspace as portable JSON at any time, temporarily deactivate your profile, or permanently delete your account—which wipes both account metadata and all associated tracking records immediately.',
    },
    {
      id: 'mern-future',
      title: '5. Future MERN Cloud Sync Notice',
      body: 'When the optional Express + MongoDB cloud backend is enabled in Phase 2, encrypted password hashing (bcrypt), HTTP-only JWT tokens, and explicit cloud opt-in controls will govern synced data.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 space-y-10">
      <div className="space-y-3 border-b border-subtle pb-8">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <Shield className="h-4 w-4" /> Privacy &amp; Data Protection
        </span>
        <h1 className="font-display text-4xl font-bold text-ink">Privacy Policy</h1>
        <p className="text-xs text-ink-muted">Last Updated: December 9, 2026 • DevTracker Platform</p>
      </div>

      <div className="space-y-8">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="space-y-2.5">
            <h2 className="font-display text-xl font-bold text-ink">{s.title}</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="rounded-2xl border border-subtle bg-surface p-5 text-xs text-ink-secondary flex flex-wrap items-center justify-between gap-3">
        <span>Want to download or purge your workspace right now?</span>
        <Link to="/account" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Open Account Center
        </Link>
      </div>
    </div>
  );
}
