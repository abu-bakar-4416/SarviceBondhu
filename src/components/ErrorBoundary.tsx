import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Wrench } from 'lucide-react';
import { useTranslation } from '../i18n';

interface ErrorBoundaryState {
  hasError: boolean;
}

function ErrorFallback() {
  const { t } = useTranslation();

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-text-primary">
      <section
        role="alert"
        className="w-full max-w-md rounded-3xl border border-border-default bg-surface p-6 text-center shadow-modal sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-bg text-danger-text">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-primary-800">
          <Wrench className="h-4 w-4" aria-hidden="true" />
          {t('app.name')}
        </div>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">
          {t('common.appErrorTitle')}
        </h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {t('common.appErrorBody')}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t('common.reloadApp')}
        </button>
      </section>
    </main>
  );
}

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep production consoles free of customer data; only the error type is useful here.
    console.error('[ServiceBondhu] UI error boundary caught:', error.name, info.componentStack);
  }

  render() {
    if (this.state.hasError) return <ErrorFallback />;
    return this.props.children;
  }
}
