import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error && parsed.operationType) {
          friendly = `Database access error (${parsed.operationType} on ${parsed.path ?? 'ledger'}): ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#DC2626]">
              <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-lg font-bold text-[#1C1B18]">
                Something went wrong
              </h1>
            </div>
            <p className="text-sm text-[#57534E] leading-relaxed break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white font-medium text-sm flex items-center justify-center gap-2 hover:bg-[#0D5C54] transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload Munshi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
