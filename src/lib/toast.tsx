import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type Tone = "green" | "red" | "amber" | "blue" | "violet";

export interface ToastData {
  id: number;
  icon: ReactNode;
  title: string;
  sub?: string;
  tone?: Tone;
  /** 0..1, shows a small progress bar (e.g. battery level) */
  progress?: number;
  /** pulsing "charging" style */
  live?: boolean;
  duration?: number;
}

export type ShowToast = (t: Omit<ToastData, "id">) => void;

interface Ctx {
  current: ToastData | null;
  show: ShowToast;
  dismiss: () => void;
}

const ToastContext = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<ToastData[]>([]);
  const nextId = useRef(1);
  const current = queue[0] ?? null;

  const show = useCallback<ShowToast>((t) => {
    setQueue((q) => [...q.slice(-3), { ...t, id: nextId.current++ }]);
  }, []);

  const dismiss = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (!current) return;
    const id = window.setTimeout(dismiss, current.duration ?? 3500);
    return () => clearTimeout(id);
  }, [current, dismiss]);

  const value = useMemo(() => ({ current, show, dismiss }), [current, show, dismiss]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast outside ToastProvider");
  return ctx;
}

export const toneColor: Record<Tone, string> = {
  green: "var(--green)",
  red: "var(--red)",
  amber: "var(--amber)",
  blue: "var(--blue)",
  violet: "var(--violet)",
};
