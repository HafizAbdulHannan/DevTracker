import { Component } from 'react';
import { RefreshCw } from 'lucide-react';
import { captureClientException } from '../utils/sentry.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error) {
    captureClientException(error, 'react.errorBoundary');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-slate-50 text-slate-900 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl card-clean p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-slate-900">
              Something went wrong
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload DevTracker</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
