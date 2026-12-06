import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Sparkles,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';

export type ActionToastKind =
  | 'present'
  | 'absent'
  | 'excused'
  | 'add_male'
  | 'add_female'
  | 'visitation'
  | 'success'
  | 'error';

export interface ToastInput {
  kind: ActionToastKind;
  title: string;
  subtitle?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
  closing: boolean;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useActionToast() {
  return useContext(ToastContext);
}

const toastThemes: Record<
  ActionToastKind,
  {
    container: string;
    iconBg: string;
    bar: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  present: {
    container:
      'border-emerald-300/90 dark:border-emerald-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-emerald-600 text-white shadow-emerald-600/30',
    bar: 'bg-emerald-600',
    Icon: CheckCircle2,
  },
  excused: {
    container:
      'border-amber-300/90 dark:border-amber-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-amber-500 text-white shadow-amber-500/30',
    bar: 'bg-amber-500',
    Icon: Clock,
  },
  absent: {
    container:
      'border-red-300/90 dark:border-red-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-red-600 text-white shadow-red-600/30',
    bar: 'bg-red-600',
    Icon: UserX,
  },
  add_male: {
    container:
      'border-sky-300/90 dark:border-sky-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-[#1B5EA8] text-white shadow-[#1B5EA8]/30',
    bar: 'bg-[#1B5EA8]',
    Icon: UserPlus,
  },
  add_female: {
    container:
      'border-rose-300/90 dark:border-rose-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-rose-600 text-white shadow-rose-600/30',
    bar: 'bg-rose-600',
    Icon: UserPlus,
  },
  visitation: {
    container:
      'border-violet-300/90 dark:border-violet-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-violet-600 text-white shadow-violet-600/30',
    bar: 'bg-violet-600',
    Icon: HeartHandshake,
  },
  success: {
    container:
      'border-sky-300/90 dark:border-sky-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-[#1B5EA8] text-white shadow-[#1B5EA8]/30',
    bar: 'bg-[#1B5EA8]',
    Icon: Sparkles,
  },
  error: {
    container:
      'border-red-300/90 dark:border-red-800/90 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100',
    iconBg: 'bg-red-600 text-white shadow-red-600/30',
    bar: 'bg-red-600',
    Icon: AlertCircle,
  },
};

export const ActionToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
  }, []);

  const showToast = useCallback(
    (input: ToastInput) => {
      const id = Date.now() + Math.floor(Math.random() * 10000);
      const duration = input.durationMs ?? 2800;

      setToasts((prev) => [...prev.slice(-2), { ...input, id, closing: false }]);

      window.setTimeout(() => {
        dismissToast(id);
      }, duration);
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <div
        aria-live="polite"
        className="no-print fixed bottom-4 left-4 right-4 sm:right-auto sm:left-5 sm:w-[340px] z-[70] flex flex-col gap-2.5 pointer-events-none"
        dir="rtl"
      >
        {toasts.map((toast) => {
          const theme = toastThemes[toast.kind];
          const Icon = theme.Icon;
          const duration = toast.durationMs ?? 2800;

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl border shadow-lg backdrop-blur-md p-3.5 flex items-center gap-3 ${
                theme.container
              } ${toast.closing ? 'anim-toast-out' : 'anim-toast-in'} ${
                toast.kind === 'error' ? 'anim-shake' : ''
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm anim-pop-in ${theme.iconBg}`}
              >
                <Icon className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold leading-snug truncate">{toast.title}</div>
                {toast.subtitle && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {toast.subtitle}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="إغلاق التنبيه"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div
                className={`absolute bottom-0 right-0 left-0 h-[3px] origin-right ${theme.bar}`}
                style={{
                  animation: `toastCountdown ${duration}ms linear forwards`,
                }}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
