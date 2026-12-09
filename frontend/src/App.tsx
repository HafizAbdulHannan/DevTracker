import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { TrackerProvider } from './context/TrackerContext';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './pages/LandingPage';

// Lazy-loaded routes for optimal initial bundle performance
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const RoutinesPage = lazy(() =>
  import('./pages/RoutinesPage').then((m) => ({ default: m.RoutinesPage }))
);
const HabitsPage = lazy(() =>
  import('./pages/HabitsPage').then((m) => ({ default: m.HabitsPage }))
);
const SchedulerPage = lazy(() =>
  import('./pages/SchedulerPage').then((m) => ({ default: m.SchedulerPage }))
);
const RoasterPage = lazy(() =>
  import('./pages/RoasterPage').then((m) => ({ default: m.RoasterPage }))
);
const QuotesPage = lazy(() =>
  import('./pages/QuotesPage').then((m) => ({ default: m.QuotesPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const DevLabPage = lazy(() =>
  import('./pages/DevLabPage').then((m) => ({ default: m.DevLabPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const FeedbackPage = lazy(() =>
  import('./pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage }))
);
const FaqPage = lazy(() => import('./pages/FaqPage').then((m) => ({ default: m.FaqPage })));
const TermsPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-24 flex flex-col items-center justify-center gap-3">
      <div className="h-9 w-9 rounded-full border-2 border-sky-500/30 border-t-sky-400 animate-spin" />
      <p className="font-mono-code text-xs text-ink-muted">Loading DevTracker module...</p>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <TrackerProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/routines" element={<RoutinesPage />} />
                  <Route path="/habits" element={<HabitsPage />} />
                  <Route path="/scheduler" element={<SchedulerPage />} />
                  <Route path="/roaster" element={<RoasterPage />} />
                  <Route path="/quotes" element={<QuotesPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/dev-lab" element={<DevLabPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/feedback" element={<FeedbackPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </TrackerProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
