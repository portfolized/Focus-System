"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, Sparkles } from "lucide-react";

type ToastType = "" | "success" | "error" | "info" | "xp";
interface ToastOptions {
  /** A button in the toast ("Undo"); clicking it runs [run] and closes the toast. */
  action?: { label: string; run: () => void };
  /** How long the toast stays, in ms (default 2.6 s, 5 s with an action). */
  duration?: number;
}
interface Toast {
  id: number;
  msg: string;
  type: ToastType;
  leaving: boolean;
  action?: ToastOptions["action"];
}

type ToastFn = (msg: string, type?: ToastType, opts?: ToastOptions) => void;
const ToastContext = createContext<ToastFn>(() => {});

let nextId = 1;

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info, xp: Sparkles } as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 300);
  }, []);

  const toast = useCallback<ToastFn>(
    (msg, type = "", opts = {}) => {
      const id = nextId++;
      setToasts((t) => [...t.slice(-3), { id, msg, type, leaving: false, action: opts.action }]);
      setTimeout(() => dismiss(id), opts.duration ?? (opts.action ? 5000 : 2600));
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.type ? ICONS[t.type] : Info;
          return (
            <div key={t.id} className={`toast ${t.type} ${t.leaving ? "leaving" : ""} ${t.action ? "has-action" : ""}`}>
              <Icon />
              <span>{t.msg}</span>
              {t.action && (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    t.action?.run();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
