export function Footer({ onOpenInfo, onOpenSettings }) {
  const companyLinks = [
    { id: 'about', label: 'About Us' },
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'cookies', label: 'Cookies' },
    { id: 'terms', label: 'Terms & Conditions' },
  ];

  const supportLinks = [
    { id: 'report', label: 'Report a Problem' },
    { id: 'contact', label: 'Contact Us' },
    { id: 'feedback', label: 'Feedback' },
    { id: 'review', label: 'Give Review' },
    { id: 'question', label: 'Ask a Question' },
    { id: 'suggestion', label: 'Give Suggestions' },
  ];

  return (
    <footer className="border-t border-slate-200 bg-white mt-12 sm:mt-16">
      <div className="mx-auto max-w-7xl 2xl:max-w-[1440px] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
        {/* Clean Link Directory */}
        {typeof onOpenInfo === 'function' ? (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 pb-6 border-b border-slate-100 text-xs">
            <div className="sm:col-span-4 space-y-2">
              <p className="font-display text-sm font-bold text-slate-900">
                Dev<span className="text-blue-600">Tracker</span>
              </p>
              <p className="text-slate-500 leading-relaxed max-w-xs">
                AI-powered consistency workspace with tasks, schedules, habits, analytics, and a
                Developer Hub built strictly on the MERN stack.
              </p>
            </div>

            <div className="sm:col-span-4 space-y-2.5">
              <p className="font-semibold text-slate-800">Company &amp; Legal</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {companyLinks.map((lnk) => (
                  <button
                    key={lnk.id}
                    type="button"
                    onClick={() => onOpenInfo(lnk.id)}
                    className="text-slate-500 hover:text-blue-600 cursor-pointer transition-colors"
                  >
                    {lnk.label}
                  </button>
                ))}
                {typeof onOpenSettings === 'function' ? (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-slate-500 hover:text-blue-600 cursor-pointer transition-colors"
                  >
                    Privacy &amp; Settings
                  </button>
                ) : null}
              </div>
            </div>

            <div className="sm:col-span-4 space-y-2.5">
              <p className="font-semibold text-slate-800">Support &amp; Community</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {supportLinks.map((lnk) => (
                  <button
                    key={lnk.id}
                    type="button"
                    onClick={() => onOpenInfo(lnk.id)}
                    className="text-slate-500 hover:text-blue-600 cursor-pointer transition-colors"
                  >
                    {lnk.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Attribution Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-xs text-slate-500">
          <p>&copy; 2026 DevTracker. All Rights Reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
            <span>
              Developed by <strong className="font-semibold text-blue-600">Hafiz Abdul Hannan</strong>
            </span>
            <span className="hidden min-[380px]:inline text-slate-300">•</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700">
              <svg viewBox="0 0 24 16" className="h-3 w-4 rounded-[2px] shrink-0" aria-hidden="true">
                <rect width="6" height="16" fill="#FFFFFF" />
                <rect x="6" width="18" height="16" fill="#01411C" />
                <circle cx="15.2" cy="8" r="4.2" fill="#FFFFFF" />
                <circle cx="16.6" cy="7.2" r="3.6" fill="#01411C" />
                <polygon
                  points="17.8,5.2 18.2,6.3 19.3,6.3 18.4,7 18.7,8.1 17.8,7.4 16.9,8.1 17.2,7 16.3,6.3 17.4,6.3"
                  fill="#FFFFFF"
                />
              </svg>
              <span>Built in Pakistan</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
