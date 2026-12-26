export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white mt-10 sm:mt-16">
      <div className="mx-auto max-w-7xl 2xl:max-w-[1440px] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-xs text-slate-500">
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
    </footer>
  );
}
