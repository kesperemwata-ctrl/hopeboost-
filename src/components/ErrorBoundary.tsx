import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Une erreur inattendue est survenue.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen hb-atmosphere flex items-center justify-center p-6 text-slate-100">
          <div className="max-w-lg w-full rounded-2xl border border-rose-400/30 bg-[#0B122A] p-8 space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">
              Incident technique détecté
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              L’application a rencontré une erreur lors de l’accès aux données. Rechargez la page ou vérifiez vos droits d’accès.
            </p>
            <pre className="max-h-40 overflow-auto rounded-xl bg-[#050816] p-3 font-mono text-xs text-rose-300">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Recharger HOPE BOOST
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
