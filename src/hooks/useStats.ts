import { useEffect, useRef, useState } from "react";
import { on } from "../lib/bridge";
import type { Stats } from "../lib/types";

/** Latest system stats from the backend (updates every 2 s). */
export function useStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => on<Stats>("sys://stats", setStats), []);
  return stats;
}

/** Rolling history of CPU % and RAM % for the small graphs (last 60 samples = 2 min). */
export function useStatsHistory(stats: Stats | null, size = 60) {
  const ref = useRef<{ cpu: number[]; mem: number[] }>({ cpu: [], mem: [] });
  const [, force] = useState(0);
  useEffect(() => {
    if (!stats) return;
    const h = ref.current;
    h.cpu = [...h.cpu, stats.cpu].slice(-size);
    h.mem = [...h.mem, stats.memTotal ? (stats.memUsed / stats.memTotal) * 100 : 0].slice(-size);
    force((n) => n + 1);
  }, [stats, size]);
  return ref.current;
}

/** Re-render every `ms` milliseconds; returns the current time. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
