import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { STORAGE_KEYS } from '../constants/categories';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function detectLanguage(): Language {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LANGUAGE) === 'en' ? 'en' : 'cs';
  } catch {
    return 'cs';
  }
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unknown error',
    };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Žádná externí telemetrie – respektujeme nulový sběr dat
  }

  private handleReload = () => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const lang = detectLanguage();
    const t = TRANSLATIONS[lang];

    return (
      <div className="safe-x safe-top safe-bottom flex min-h-[100dvh] items-center justify-center bg-surface-page p-4 text-neutral-950 dark:text-neutral-100">
        <div className="w-full max-w-md space-y-3 rounded-xl border border-neutral-200 bg-surface-card p-6 text-center dark:border-neutral-800">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-base font-bold">{t.errorBoundaryTitle}</h1>
          <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
            {t.errorBoundaryDesc}
          </p>
          {this.state.errorMessage && (
            <p className="break-words rounded-lg bg-neutral-100 px-3 py-2 font-mono text-[11px] text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
              {this.state.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="btn-ink-fill tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-xs font-semibold text-white dark:bg-neutral-100 dark:text-neutral-950"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.reloadAppBtn}</span>
          </button>
        </div>
      </div>
    );
  }
}
