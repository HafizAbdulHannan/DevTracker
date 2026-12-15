import { Database, Square } from 'lucide-react';

export function Navbar({ dbMode, activeTimer, activeTaskTitle, onStopTimer }) {
  const formatElapsed = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Clean Brand Logo */}
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm">
            <svg viewBox="0 0 64 64" fill="none" className="h-full w-full p-1.5" aria-hidden="true">
              <path
                d="M20 21L11 32L20 43"
                stroke="#FFFFFF"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M44 21L53 32L44 43"
                stroke="#BFDBFE"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M23 37L29 30L34 35L42 23"
                stroke="#FFFFFF"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <span className="font-display text-lg font-bold text-slate-900">
              Dev<span className="text-blue-600">Tracker</span>
            </span>
            <p className="text-[11px] text-slate-500 leading-none">MERN Stack Tracker</p>
          </div>
        </div>

        {/* Right: Running Timer + DB Mode Pill */}
        <div className="flex items-center gap-2.5">
          {activeTimer ? (
            <button
              type="button"
              onClick={onStopTimer}
              title={`Stop timer for ${activeTaskTitle || 'task'}`}
              className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
              <span className="font-mono-code">{formatElapsed(activeTimer.elapsedSeconds)}</span>
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : null}

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              dbMode === 'mongodb'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-blue-200 bg-blue-50 text-blue-700'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>{dbMode === 'mongodb' ? 'MongoDB Live' : 'Express API Live'}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
