import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { TimerOff } from "lucide-react";
import { useStored } from "../lib/storage";
import { useToast } from "../lib/toast";
import { chime, notify } from "../lib/alerts";
import { useNow } from "./useStats";

export interface Timer {
  id: string;
  name: string;
  /** total length, ms */
  duration: number;
  /** when running: the moment it ends (unix ms) */
  endAt: number | null;
  /** when paused: time left, ms */
  remaining: number;
  done: boolean;
}

export interface Stopwatch {
  startedAt: number | null;
  elapsed: number;
  laps: number[];
}

interface State {
  timers: Timer[];
  stopwatch: Stopwatch;
}

interface Ctx extends State {
  now: number;
  left: (t: Timer) => number;
  add: (name: string, ms: number, start?: boolean) => void;
  start: (id: string) => void;
  pause: (id: string) => void;
  reset: (id: string) => void;
  remove: (id: string) => void;
  swStart: () => void;
  swPause: () => void;
  swReset: () => void;
  swLap: () => void;
  swElapsed: () => number;
  /** running timer that ends first (for the closed notch) */
  next: Timer | null;
}

const TimersContext = createContext<Ctx | null>(null);

export function TimersProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useStored<State>("nb.timers", { timers: [], stopwatch: { startedAt: null, elapsed: 0, laps: [] } });
  const { show } = useToast();
  const now = useNow(250);
  const firing = useRef(new Set<string>());

  const left = useCallback((t: Timer) => (t.endAt ? Math.max(0, t.endAt - Date.now()) : t.remaining), []);

  // Finish timers that reached zero.
  useEffect(() => {
    const finished = state.timers.filter((t) => t.endAt && t.endAt <= now && !firing.current.has(t.id));
    if (!finished.length) return;
    finished.forEach((t) => firing.current.add(t.id));
    setState((s) => ({
      ...s,
      timers: s.timers.map((t) => (finished.some((f) => f.id === t.id) ? { ...t, endAt: null, remaining: 0, done: true } : t)),
    }));
    finished.forEach((t) => {
      chime(3);
      show({ icon: <TimerOff size={18} />, title: `${t.name} is done`, sub: "Timer finished", tone: "violet", duration: 7000 });
      notify(`${t.name} is done`, "Your timer has finished.");
    });
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = useCallback(
    (id: string, fn: (t: Timer) => Timer) => setState((s) => ({ ...s, timers: s.timers.map((t) => (t.id === id ? fn(t) : t)) })),
    [setState],
  );

  const ctx = useMemo<Ctx>(() => {
    const sw = state.stopwatch;
    const running = state.timers.filter((t) => t.endAt).sort((a, b) => a.endAt! - b.endAt!);
    return {
      ...state,
      now,
      left,
      next: running[0] ?? null,
      add: (name, ms, start = true) =>
        setState((s) => ({
          ...s,
          timers: [
            ...s.timers,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: name.trim() || `Timer ${s.timers.length + 1}`,
              duration: ms,
              endAt: start ? Date.now() + ms : null,
              remaining: ms,
              done: false,
            },
          ],
        })),
      start: (id) => {
        firing.current.delete(id); // may finish (and alert) again
        patch(id, (t) => (t.endAt ? t : { ...t, done: false, endAt: Date.now() + (t.done || t.remaining <= 0 ? t.duration : t.remaining) }));
      },
      pause: (id) => patch(id, (t) => (t.endAt ? { ...t, remaining: Math.max(0, t.endAt - Date.now()), endAt: null } : t)),
      reset: (id) => patch(id, (t) => ({ ...t, endAt: null, remaining: t.duration, done: false })),
      remove: (id) => setState((s) => ({ ...s, timers: s.timers.filter((t) => t.id !== id) })),
      swElapsed: () => sw.elapsed + (sw.startedAt ? Date.now() - sw.startedAt : 0),
      swStart: () => setState((s) => (s.stopwatch.startedAt ? s : { ...s, stopwatch: { ...s.stopwatch, startedAt: Date.now() } })),
      swPause: () =>
        setState((s) =>
          s.stopwatch.startedAt
            ? { ...s, stopwatch: { ...s.stopwatch, elapsed: s.stopwatch.elapsed + Date.now() - s.stopwatch.startedAt, startedAt: null } }
            : s,
        ),
      swReset: () => setState((s) => ({ ...s, stopwatch: { startedAt: null, elapsed: 0, laps: [] } })),
      swLap: () =>
        setState((s) => {
          const total = s.stopwatch.elapsed + (s.stopwatch.startedAt ? Date.now() - s.stopwatch.startedAt : 0);
          return { ...s, stopwatch: { ...s.stopwatch, laps: [total, ...s.stopwatch.laps].slice(0, 50) } };
        }),
    };
  }, [state, now, left, patch, setState]);

  return <TimersContext.Provider value={ctx}>{children}</TimersContext.Provider>;
}

export function useTimers() {
  const ctx = useContext(TimersContext);
  if (!ctx) throw new Error("useTimers outside TimersProvider");
  return ctx;
}
