import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from './cn';
import { ToastContext, type ToastTone } from './toast-context';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setToast({ id: Date.now(), message, tone });
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, 4000);
    },
    [],
  );

  useEffect(() => () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 md:bottom-6 animate-[modalEnter_var(--dur-base)_var(--ease-soft)]"
        >
          <div className="flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-[var(--radius-pill)] bg-[var(--ink-900)] py-2.5 pl-4 pr-2.5 text-xs font-medium text-[var(--text-on-ink)] shadow-[var(--shadow-float)]">
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--healthy)]" aria-hidden="true" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--critical)]" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[var(--brand-400)]" aria-hidden="true" />
            )}
            <span className="truncate">{toast.message}</span>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss notification"
              className={cn(
                'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100 cursor-pointer',
              )}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
