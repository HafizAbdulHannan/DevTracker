import { useCallback, useEffect, useState } from 'react';
import {
  Bug,
  Check,
  ChevronDown,
  Cookie,
  ExternalLink,
  FileText,
  HelpCircle,
  Info,
  Lightbulb,
  Mail,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  createCommunitySubmission,
  deleteCommunitySubmission,
  fetchCommunitySubmissions,
  toggleSuggestionUpvote,
} from '../services/api.js';

export const INFO_PAGES = [
  { id: 'about', group: 'About & Legal', label: 'About Us', icon: Info },
  { id: 'privacy-policy', group: 'About & Legal', label: 'Privacy Policy', icon: ShieldCheck },
  { id: 'cookies', group: 'About & Legal', label: 'Cookies', icon: Cookie },
  { id: 'terms', group: 'About & Legal', label: 'Terms & Conditions', icon: FileText },
  { id: 'report', group: 'Support & Community', label: 'Report a Problem', icon: Bug },
  { id: 'contact', group: 'Support & Community', label: 'Contact Us', icon: Mail },
  { id: 'feedback', group: 'Support & Community', label: 'Feedback', icon: MessageSquarePlus },
  { id: 'review', group: 'Support & Community', label: 'Give Review', icon: Star },
  { id: 'question', group: 'Support & Community', label: 'Ask a Question', icon: HelpCircle },
  { id: 'suggestion', group: 'Support & Community', label: 'Give Suggestions', icon: Lightbulb },
];

const SEVERITY_STYLES = {
  low: 'bg-slate-100 border-slate-200 text-slate-700',
  medium: 'bg-amber-50 border-amber-200 text-amber-800',
  high: 'bg-orange-50 border-orange-200 text-orange-800',
  critical: 'bg-rose-50 border-rose-200 text-rose-700',
};

function getClientDiagnostics() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return '';
  const ua = navigator.userAgent || '';
  const browser = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
    ? 'Chrome'
    : ua.includes('Firefox')
    ? 'Firefox'
    : ua.includes('Safari')
    ? 'Safari'
    : 'Browser';
  const form = window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop';
  return `${browser} · ${window.innerWidth}×${window.innerHeight} · ${form}`;
}

const QUICK_FAQS = [
  {
    q: 'How do background reminders work when the browser is closed?',
    a: 'Enable Background Web Push in Privacy & Settings → Notifications, and keep Email Reminders ON. Our Node.js scheduler checks due rules every 30 seconds and delivers real Push and SMTP email alerts to your account.',
  },
  {
    q: 'Are my passwords encrypted safely?',
    a: 'Yes. DevTracker never stores plain-text passwords. Every password is hashed with a unique random salt using Node.js crypto scrypt and verified in constant time.',
  },
  {
    q: 'Can I stop the AI companion from reading my tasks and habits?',
    a: 'Yes. Open Privacy & Settings → Privacy & Data and turn OFF "AI Workspace Context Access". The backend immediately restricts task and habit context from all Gemini AI requests.',
  },
  {
    q: 'How do I export or permanently delete all of my data?',
    a: 'Go to Privacy & Settings → Privacy & Data to download a complete JSON archive of your account. To erase everything permanently, visit Danger Zone and confirm with your current password.',
  },
  {
    q: 'Will more roles beyond Developer be added later?',
    a: 'Yes. The role system is modular by design — currently Developer is live with the 38-language Code Compiler, Developer Tools, Tips & Tricks, and Live Tech News, and additional role workspaces can be plugged in seamlessly.',
  },
];

const STORAGE_ITEMS = [
  { key: 'devtracker_token', purpose: 'Signed JWT session token keeping you logged in', required: 'Essential' },
  { key: 'devtracker_theme', purpose: 'Remembers your Light or Dark mode preference', required: 'Preference' },
  { key: 'devtracker_gemini_voice', purpose: 'Stores your chosen Gemini AI companion voice', required: 'Preference' },
  { key: 'devtracker_daily_quote_v1', purpose: 'Caches today’s quote for instant Dashboard loads', required: 'Performance' },
  { key: 'devtracker_compiler_drafts_v1', purpose: 'Saves unsaved code edits in the Code Compiler', required: 'Functional' },
  { key: 'devtracker_saved_tips_v1', purpose: 'Stores bookmarked Developer Tips & Tricks locally', required: 'Preference' },
];

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function StarPicker({ value, onChange }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value;
        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
            className="p-1 cursor-pointer transition-transform hover:scale-110"
          >
            <Star
              className={`h-6 w-6 ${
                active ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
              }`}
            />
          </button>
        );
      })}
      <span className="ml-2 font-mono-code text-xs font-semibold text-slate-600">
        {value > 0 ? `${value}/5` : 'Select rating'}
      </span>
    </div>
  );
}

export function InfoSupportWorkspace({
  page = 'about',
  user,
  onOpenSettings,
}) {
  const [items, setItems] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [avgRating, setAvgRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [ratingDist, setRatingDist] = useState({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });

  // Form states
  const [authorName, setAuthorName] = useState(user?.name || '');
  const [authorEmail, setAuthorEmail] = useState(user?.email || '');
  const [category, setCategory] = useState('General');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(5);
  const [priority, setPriority] = useState('medium');
  const [severity, setSeverity] = useState('medium');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [openFaq, setOpenFaq] = useState(0);

  const isSubmissionPage = ['report', 'contact', 'feedback', 'review', 'question', 'suggestion'].includes(page);

  useEffect(() => {
    setAuthorName(user?.name || '');
    setAuthorEmail(user?.email || '');
  }, [user]);

  useEffect(() => {
    setSuccessMsg('');
    setErrorMsg('');
    setSubject('');
    setMessage('');
    if (page === 'feedback') setCategory('UI & Design');
    else if (page === 'report') setCategory('Dashboard');
    else if (page === 'question') setCategory('Features & Setup');
    else if (page === 'suggestion') setCategory('Developer Hub');
    else setCategory('General');
  }, [page]);

  const loadList = useCallback(async () => {
    if (!isSubmissionPage) return;
    setLoadingList(true);
    try {
      const res = await fetchCommunitySubmissions(page);
      setItems(Array.isArray(res.items) ? res.items : []);
      if (page === 'review') {
        setAvgRating(res.averageRating || 0);
        setTotalReviews(res.totalReviews || 0);
        setRatingDist(res.ratingDistribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
      }
    } catch {
      setItems([]);
    } finally {
      setLoadingList(false);
    }
  }, [page, isSubmissionPage]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    try {
      setSubmitting(true);
      await createCommunitySubmission({
        type: page,
        authorName: authorName.trim(),
        authorEmail: authorEmail.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
        rating: page === 'review' || page === 'feedback' ? rating : null,
        priority: page === 'suggestion' ? priority : '',
        severity: page === 'report' ? severity : '',
        diagnostics: page === 'report' && includeDiagnostics ? getClientDiagnostics() : '',
      });
      setSubject('');
      setMessage('');
      setSuccessMsg(
        page === 'report'
          ? 'Problem report saved! You can track its status below.'
          : page === 'review'
          ? 'Thank you! Your review is now live.'
          : page === 'suggestion'
          ? 'Suggestion posted to the community roadmap!'
          : page === 'contact'
          ? 'Message received and saved. Thank you for reaching out!'
          : page === 'question'
          ? 'Question submitted! You can track it below.'
          : 'Feedback saved — thank you for helping improve DevTracker!'
      );
      await loadList();
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (id) => {
    try {
      const res = await toggleSuggestionUpvote(id);
      setItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? { ...it, upvotesCount: res.upvotesCount, hasUpvoted: res.hasUpvoted }
            : it
        )
      );
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteCommunitySubmission(id);
      await loadList();
    } catch {
      // ignore
    }
  };

  return (
      <div className="space-y-5 min-w-0">
        {/* === 1. ABOUT US === */}
        {page === 'about' ? (
          <div className="rounded-2xl card-clean p-6 sm:p-8 space-y-6 dt-reveal">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Built to Keep Developers Consistent Every Day
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                DevTracker is an AI-powered productivity workspace built strictly on the MERN stack
                (MongoDB Atlas, Express.js, React.js, and Node.js). It brings daily task queues,
                recurring schedules, habit adoption &amp; quitting streaks, real-time analytics,
                a 38-language code compiler, and a live Gemini AI companion into one clean interface.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { title: 'Real Cloud Sync', desc: 'MongoDB Atlas persistence, salted scrypt auth, Web Push & SMTP reminders.' },
                { title: 'Live AI Companion', desc: 'Gemini text chat, real-time voice sessions, and Puck-narrated daily quotes.' },
                { title: 'Developer Role Hub', desc: '38-language compiler, offline dev utilities, tips & tricks, and live tech news.' },
              ].map((card) => (
                <div key={card.title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-slate-900">{card.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-blue-700">Creator &amp; Maintainer</p>
                <p className="font-display text-lg font-bold text-slate-900">
                  Hafiz Abdul Hannan · Built in Pakistan
                </p>
                <p className="text-xs text-slate-600">
                  Focused on clean design, practical full-stack engineering, and real user value.
                </p>
              </div>
              <a
                href="https://github.com/HafizAbdulHannan/DevTracker"
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>GitHub Repository</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ) : null}

        {/* === 2. PRIVACY POLICY === */}
        {page === 'privacy-policy' || page === 'privacy' ? (
          <div className="rounded-2xl card-clean p-6 sm:p-8 space-y-5 dt-reveal">
            <div className="space-y-1 pb-4 border-b border-slate-100">
              <h2 className="font-display text-2xl font-bold text-slate-900">Privacy Policy</h2>
              <p className="text-xs text-slate-500">Effective Date: December 2026 · Zero ads, zero data selling</p>
            </div>

            {[
              {
                title: '1. Data We Collect',
                body: 'When you create an account, we store your name, email address, selected role, bio, encrypted password hash (salted scrypt), timezone, and preferences. Workspace content you create—tasks, schedules, habits, code snippets, and community submissions—is stored securely in MongoDB Atlas under your user ID.',
              },
              {
                title: '2. Password & Session Security',
                body: 'Plain-text passwords are never stored or logged. Passwords are hashed using Node.js crypto scrypt with unique salts. Active sessions use signed JWT tokens supporting immediate global revocation ("Sign Out Everywhere").',
              },
              {
                title: '3. AI Companion & Voice Processing',
                body: 'Messages sent to DevTracker AI and Read Aloud audio requests are processed via Google Gemini APIs. You can disable "AI Workspace Context Access" anytime in Privacy & Settings to prevent your live tasks and habits from being included in AI requests.',
              },
              {
                title: '4. Reminders, Push & Email',
                body: 'If enabled, browser push subscription endpoints and your email address are used strictly to send task reminders and password-reset OTP codes—never for marketing spam.',
              },
              {
                title: '5. Your Control & Rights',
                body: 'You can export your complete account data as JSON, pause your account via deactivation, or permanently delete your account and all associated records at any time from Privacy & Settings.',
              },
            ].map((sec) => (
              <section key={sec.title} className="space-y-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  {sec.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{sec.body}</p>
              </section>
            ))}

            {typeof onOpenSettings === 'function' ? (
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Manage Privacy &amp; Settings
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* === 3. COOKIES & STORAGE POLICY === */}
        {page === 'cookies' ? (
          <div className="rounded-2xl card-clean p-6 sm:p-8 space-y-5 dt-reveal">
            <div className="space-y-1 pb-4 border-b border-slate-100">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Cookies &amp; Local Storage Policy
              </h2>
              <p className="text-xs text-slate-500">
                DevTracker uses zero third-party advertising cookies or cross-site trackers.
              </p>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              We use browser local storage and a lightweight Service Worker solely to keep your
              session active, preserve your preferences, and deliver fast offline-ready performance.
            </p>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[480px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Storage Key</th>
                    <th className="px-4 py-2.5 font-semibold">Purpose</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STORAGE_ITEMS.map((item) => (
                    <tr key={item.key}>
                      <td className="px-4 py-2.5 font-mono-code font-semibold text-blue-700 whitespace-nowrap">
                        {item.key}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{item.purpose}</td>
                      <td className="px-4 py-2.5 text-slate-700 font-medium">{item.required}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {typeof onOpenSettings === 'function' ? (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Cookie className="h-3.5 w-3.5" /> Clear Local Storage in Settings
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* === 4. TERMS & CONDITIONS === */}
        {page === 'terms' ? (
          <div className="rounded-2xl card-clean p-6 sm:p-8 space-y-5 dt-reveal">
            <div className="space-y-1 pb-4 border-b border-slate-100">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Terms &amp; Conditions
              </h2>
              <p className="text-xs text-slate-500">Last updated: December 2026</p>
            </div>

            {[
              {
                title: '1. Account Responsibility',
                body: 'You are responsible for keeping your DevTracker credentials secure and for all activity under your account. Use a strong unique password and sign out on shared devices.',
              },
              {
                title: '2. Code Compiler Fair Use',
                body: 'The 38-language Code Compiler and Live Sandbox are provided for learning, prototyping, and debugging. Do not submit malicious scripts, denial-of-service loops, or unauthorized network scans. Execution is rate-limited per account.',
              },
              {
                title: '3. AI Companion Disclaimer',
                body: 'DevTracker AI provides motivational coaching, productivity guidance, and playful banter. It does not replace medical, legal, financial, or mental health professionals.',
              },
              {
                title: '4. Community Submissions',
                body: 'Reviews and feature suggestions posted to DevTracker should remain respectful and constructive. Spam or abusive content may be removed.',
              },
              {
                title: '5. Intellectual Property',
                body: 'All code samples, tasks, and habits you create remain yours. The DevTracker brand, interface design, and platform source code belong to Hafiz Abdul Hannan.',
              },
            ].map((sec) => (
              <section key={sec.title} className="space-y-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  {sec.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{sec.body}</p>
              </section>
            ))}
          </div>
        ) : null}

        {/* === 5–9. INTERACTIVE REAL MONGODB PAGES (Contact, Feedback, Review, Question, Suggestion) === */}
        {isSubmissionPage ? (
          <div className="space-y-5 dt-reveal">
            {/* Review Summary KPI Header */}
            {page === 'review' ? (
              <div className="rounded-2xl card-clean p-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-4 text-center sm:text-left space-y-1">
                  <p className="font-mono-code text-4xl font-bold text-slate-900">
                    {totalReviews > 0 ? avgRating.toFixed(1) : '—'}
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${
                          s <= Math.round(avgRating)
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">
                    {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
                  </p>
                </div>

                <div className="sm:col-span-8 space-y-1.5 text-xs">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = ratingDist[star] || 0;
                    const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
                    return (
                      <div key={star} className="flex items-center gap-2.5">
                        <span className="font-mono-code w-8 text-slate-600">{star}★</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-code w-8 text-right text-slate-500">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Submission Form */}
            <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {INFO_PAGES.find((p) => p.id === page)?.label}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {page === 'report'
                    ? 'Found a bug, crash, broken layout, or missing feature? Log it below and track it.'
                    : page === 'contact'
                    ? 'Send a direct message saved securely to our database.'
                    : page === 'feedback'
                    ? 'Share what is working well and what we should sharpen next.'
                    : page === 'review'
                    ? 'Rate your experience with DevTracker — reviews appear below live.'
                    : page === 'question'
                    ? 'Ask about features, setup, reminders, or future roles.'
                    : 'Suggest a feature or new role workspace and upvote community ideas.'}
                </p>
              </div>

              {successMsg ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 flex items-center gap-2 dt-reveal">
                  <Check className="h-4 w-4 shrink-0 dt-check-pop" />
                  <span>{successMsg}</span>
                </div>
              ) : null}

              {errorMsg ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              ) : null}

              {page === 'review' || page === 'feedback' ? (
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Rating</span>
                  <StarPicker value={rating} onChange={setRating} />
                </div>
              ) : null}

              {page === 'contact' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Your name"
                    className="rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm"
                  />
                  <input
                    type="email"
                    required
                    value={authorEmail}
                    onChange={(e) => setAuthorEmail(e.target.value)}
                    placeholder="Your email"
                    className="rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {page !== 'contact' ? (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    aria-label="Category"
                    className="sm:col-span-4 rounded-xl input-clean px-3 py-2.5 text-xs font-medium text-slate-800"
                  >
                    {(page === 'report'
                      ? [
                          'Dashboard',
                          'Tasks & Schedule',
                          'Analytics',
                          'Habits',
                          'Developer Hub & Compiler',
                          'AI Companion & Voice',
                          'Notifications & Reminders',
                          'Account & Login',
                          'UI & Responsive Layout',
                          'Other',
                        ]
                      : page === 'suggestion'
                      ? ['Dashboard', 'Tasks & Schedule', 'Habits', 'Developer Hub', 'Analytics', 'AI Companion', 'New Role']
                      : ['General', 'UI & Design', 'AI Companion', 'Code Compiler', 'Analytics', 'Reminders', 'Bug Report']
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : null}

                <input
                  type="text"
                  maxLength={140}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={
                    page === 'report'
                      ? 'Short problem summary (e.g. Timer button overlaps on mobile)'
                      : page === 'review'
                      ? 'Short headline (e.g. Cleanest tracker I have used)'
                      : page === 'suggestion'
                      ? 'Feature or role title (e.g. Student Role Workspace)'
                      : page === 'question'
                      ? 'Short question title'
                      : 'Subject'
                  }
                  className={`${
                    page === 'contact'
                      ? 'sm:col-span-12'
                      : page === 'suggestion' || page === 'report'
                      ? 'sm:col-span-5'
                      : 'sm:col-span-8'
                  } rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm`}
                />

                {page === 'suggestion' ? (
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    aria-label="Priority"
                    className="sm:col-span-3 rounded-xl input-clean px-3 py-2.5 text-xs font-medium text-slate-800"
                  >
                    <option value="low">Nice to have</option>
                    <option value="medium">Important</option>
                    <option value="high">High priority</option>
                  </select>
                ) : page === 'report' ? (
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    aria-label="Severity"
                    className="sm:col-span-3 rounded-xl input-clean px-3 py-2.5 text-xs font-medium text-slate-800"
                  >
                    <option value="low">Low severity</option>
                    <option value="medium">Medium severity</option>
                    <option value="high">High severity</option>
                    <option value="critical">Critical / Blocking</option>
                  </select>
                ) : null}
              </div>

              <textarea
                required
                minLength={5}
                maxLength={2500}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  page === 'report'
                    ? 'Describe what happened and the steps to reproduce it...'
                    : page === 'contact'
                    ? 'Write your message...'
                    : page === 'feedback'
                    ? 'Tell us what you loved or what felt confusing...'
                    : page === 'review'
                    ? 'Write your honest review of DevTracker...'
                    : page === 'question'
                    ? 'Type your question in detail...'
                    : 'Describe the feature or role idea and why it would help...'
                }
                className="w-full rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm resize-y"
              />

              {page === 'report' ? (
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeDiagnostics}
                    onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                    className="accent-blue-600 rounded"
                  />
                  <span>
                    Include non-sensitive device info ({getClientDiagnostics() || 'browser & screen size'})
                  </span>
                </label>
              ) : null}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs shadow-blue-600/20"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit'}</span>
                </button>
              </div>
            </form>

            {/* Quick FAQ Accordion on Ask a Question */}
            {page === 'question' ? (
              <div className="rounded-2xl card-clean overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Frequently Asked Questions
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {QUICK_FAQS.map((faq, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div key={faq.q}>
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                          className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-semibold text-slate-800">
                            {faq.q}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180 text-blue-600' : ''
                            }`}
                          />
                        </button>
                        <div
                          className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <p className="px-5 pb-4 text-xs text-slate-600 leading-relaxed">
                              {faq.a}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Live Submissions List */}
            <div className="rounded-2xl card-clean p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {page === 'review'
                    ? `Community Reviews (${items.length})`
                    : page === 'suggestion'
                    ? `Community Suggestions (${items.length})`
                    : page === 'report'
                    ? `Your Problem Reports (${items.length})`
                    : `Your Recent Submissions (${items.length})`}
                </h3>
              </div>

              {loadingList ? (
                <div className="space-y-2">
                  <div className="h-16 rounded-xl dt-skeleton" />
                  <div className="h-16 rounded-xl dt-skeleton" />
                </div>
              ) : items.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No entries yet — be the first to post above.
                </p>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.subject ? (
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {item.subject}
                              </p>
                            ) : null}
                            {item.category ? (
                              <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                {item.category}
                              </span>
                            ) : null}
                            {item.priority ? (
                              <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 capitalize">
                                {item.priority}
                              </span>
                            ) : null}
                            {item.severity ? (
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                  SEVERITY_STYLES[item.severity] || SEVERITY_STYLES.medium
                                }`}
                              >
                                {item.severity} severity
                              </span>
                            ) : null}
                            {page === 'report' && item.status ? (
                              <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 capitalize">
                                {item.status}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">{item.authorName}</span>
                            <span>•</span>
                            <span>{formatDate(item.createdAt)}</span>
                            {item.rating ? (
                              <>
                                <span>•</span>
                                <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono-code font-semibold">
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                  {item.rating}/5
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {page === 'suggestion' ? (
                            <button
                              type="button"
                              onClick={() => void handleUpvote(item.id)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-mono-code font-semibold cursor-pointer transition-colors ${
                                item.hasUpvoted
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600'
                              }`}
                            >
                              <ThumbsUp className="h-3 w-3" />
                              {item.upvotesCount}
                            </button>
                          ) : null}

                          {item.isMine ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(item.id)}
                              aria-label="Delete submission"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                        {item.message}
                      </p>
                      {item.diagnostics ? (
                        <p className="text-[11px] font-mono-code text-slate-400">
                          Device: {item.diagnostics}
                        </p>
                      ) : null}
                      {item.adminReply ? (
                        <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs space-y-1">
                          <p className="font-semibold text-blue-800">
                            Official Reply{item.repliedBy ? ` · ${item.repliedBy}` : ''}
                          </p>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                            {item.adminReply}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
  );
}
