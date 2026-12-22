'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X, Undo2 } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'warning' | 'info' | 'undo';

interface ToastItem {
  id: string;
  type: ToastKind;
  message: string;
  onUndo?: () => void;
}

interface ToastContextValue {
  success: (msg: string) => void;
  error: (msg: string) => void;
  warning: (msg: string) => void;
  info: (msg: string) => void;
  undo: (msg: string, onUndo: () => void) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((type: ToastKind, message: string, onUndo?: () => void) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, type, message, onUndo }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, type === 'undo' ? 5500 : 4000);
  }, []);

  const dismiss = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider
      value={{
        success: (m) => push('success', m),
        error: (m) => push('error', m),
        warning: (m) => push('warning', m),
        info: (m) => push('info', m),
        undo: (m, onUndo) => push('undo', m, onUndo),
      }}
    >
      {children}
      <div className="fixed top-4 right-4 z-[120] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-[16px] border px-4 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.12)] backdrop-blur-2xl text-[13px] font-medium transition-all animate-sheet-up ${
              t.type === 'success'
                ? 'bg-white/95 border-[#1F8A5B]/20 text-[#1D1D1F]'
                : t.type === 'error'
                ? 'bg-white/95 border-[#C8373B]/25 text-[#C8373B]'
                : t.type === 'warning'
                ? 'bg-[#FDF6E9]/95 border-[#B26A00]/20 text-[#B26A00]'
                : 'bg-[#1D1D1F]/95 border-white/10 text-white'
            }`}
          >
            <span className="shrink-0">
              {t.type === 'success' && <CheckCircle2 className="h-4 w-4 text-[#1F8A5B]" />}
              {t.type === 'error' && <XCircle className="h-4 w-4 text-[#C8373B]" />}
              {t.type === 'warning' && <AlertTriangle className="h-4 w-4 text-[#B26A00]" />}
              {t.type === 'info' && <Info className="h-4 w-4 text-[#0071E3]" />}
              {t.type === 'undo' && <Undo2 className="h-4 w-4 text-white/70" />}
            </span>
            <span className="flex-1 leading-snug">{t.message}</span>
            {t.type === 'undo' && t.onUndo && (
              <button
                onClick={() => {
                  t.onUndo?.();
                  dismiss(t.id);
                }}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-[12px] font-semibold cursor-pointer"
              >
                Undo
              </button>
            )}
            <button onClick={() => dismiss(t.id)} className="opacity-50 hover:opacity-100 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
      undo: () => {},
    };
  }
  return ctx;
}
