import { Link } from 'react-router-dom';
import { DevTrackerLogo } from '../brand/DevTrackerLogo';

export function Footer() {
  const year = 2026;

  return (
    <footer className="border-t border-subtle bg-surface mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-subtle">
          <div className="lg:col-span-4 space-y-4">
            <DevTrackerLogo size="md" />
            <p className="text-sm text-ink-secondary max-w-xs leading-relaxed">
              A calm, honest workspace for daily routines, habit building, visual analytics,
              bilingual English &amp; Urdu wisdom, and developer focus.
            </p>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-ink">Tracking</h3>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link to="/dashboard" className="hover:text-brand transition-colors">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link to="/routines" className="hover:text-brand transition-colors">
                  Daily Routine
                </Link>
              </li>
              <li>
                <Link to="/habits?tab=make" className="hover:text-brand transition-colors">
                  Habit Maker
                </Link>
              </li>
              <li>
                <Link to="/habits?tab=remove" className="hover:text-brand transition-colors">
                  Habit Remover
                </Link>
              </li>
              <li>
                <Link to="/scheduler" className="hover:text-brand transition-colors">
                  Scheduler &amp; Reminders
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-ink">Explore</h3>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link to="/analytics" className="hover:text-brand transition-colors">
                  Visual Analytics
                </Link>
              </li>
              <li>
                <Link to="/roaster" className="hover:text-brand transition-colors">
                  AI Voice Roaster
                </Link>
              </li>
              <li>
                <Link to="/quotes" className="hover:text-brand transition-colors">
                  English &amp; Urdu Quotes
                </Link>
              </li>
              <li>
                <Link to="/dev-lab" className="hover:text-brand transition-colors">
                  Developer Lab
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-brand transition-colors">
                  Account Center
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-ink">Company &amp; Legal</h3>
            <ul className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm text-ink-muted">
              <li>
                <Link to="/about" className="hover:text-brand transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-brand transition-colors">
                  Terms
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-brand transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-brand transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/feedback" className="hover:text-brand transition-colors">
                  Feedback
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-brand transition-colors">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Clean Copyright & Creator Bar */}
        <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <p>&copy; {year} DevTracker. All Rights Reserved. Copyright &copy; {year}.</p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-ink-secondary">
              Developed by{' '}
              <strong className="font-semibold text-brand">Hafiz Abdul Hannan</strong>
            </span>
            <span className="text-ink-muted/40">•</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-raised px-3 py-1 font-medium text-ink">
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
