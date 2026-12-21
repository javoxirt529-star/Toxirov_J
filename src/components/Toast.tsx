import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Sparkles, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'levelup';

interface ToastItem {
  id: string;
  msg: string;
  type: ToastType;
}

type PushFn = (msg: string, type?: ToastType, _icon?: string) => void;

const ToastCtx = createContext<PushFn>(() => {});

export function useToast(): PushFn {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback<PushFn>((msg, type = 'success') => {
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
    setToasts((prev) => [...prev.slice(-3), { id, msg, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3400);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed top-4 right-4 z-[120] flex flex-col gap-2 max-w-[360px] w-[calc(100vw-2rem)] pointer-events-none" aria-live="polite">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg border text-sm font-medium shadow-xl transition-transform ${
              item.type === 'error'
                ? 'bg-[#1D1214] border-[#EF4444]/40 text-[#FECACA]'
                : item.type === 'levelup'
                ? 'bg-[#1D1910] border-[#EAB308]/50 text-[#FEF08A]'
                : 'bg-[#121614] border-[#22C55E]/35 text-[#E5F7EC]'
            }`}
          >
            {item.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0" />
            ) : item.type === 'levelup' ? (
              <Sparkles className="w-4 h-4 text-[#EAB308] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
            )}
            <span className="flex-1 leading-snug">{item.msg}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Yopish"
              className="text-[#9398A6] hover:text-[#F5F2EB] transition-colors p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
