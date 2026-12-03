import { useEffect } from "react";
import { getCurrentWindow, PhysicalPosition, primaryMonitor } from "@tauri-apps/api/window";
import { ArrowDown, ArrowUp, Cpu, MemoryStick } from "lucide-react";
import { isTauri } from "../lib/bridge";
import { useSettings } from "../lib/settings";
import { fmtSpeed } from "../lib/format";
import { useStats } from "../hooks/useStats";
import { BatteryIcon } from "./ui";

const POS_KEY = "nb.statsbar.pos";

/** Small floating bar (separate window) with CPU, RAM, network and battery. Drag it anywhere. */
export default function StatsBar() {
  const stats = useStats();
  const { settings } = useSettings();

  useEffect(() => {
    if (!isTauri) return;
    const w = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    (async () => {
      const saved = localStorage.getItem(POS_KEY);
      if (saved) {
        const { x, y } = JSON.parse(saved);
        await w.setPosition(new PhysicalPosition(x, y));
      } else {
        // default: bottom-right, just above the taskbar
        const m = await primaryMonitor();
        if (m) {
          const area = (m as unknown as { workArea?: { position: { x: number; y: number }; size: { width: number; height: number } } }).workArea ?? { position: m.position, size: m.size };
          const s = m.scaleFactor;
          const x = area.position.x + area.size.width - Math.round(272 * s);
          const y = area.position.y + area.size.height - Math.round(40 * s);
          await w.setPosition(new PhysicalPosition(x, y));
        }
      }
      unlisten = await w.onMoved(({ payload }) => localStorage.setItem(POS_KEY, JSON.stringify({ x: payload.x, y: payload.y })));
    })();
    return () => unlisten?.();
  }, []);

  const memPct = stats && stats.memTotal ? (stats.memUsed / stats.memTotal) * 100 : 0;
  const b = stats?.battery;

  return (
    <div className={isTauri ? "h-full w-full" : "p-6"}>
      <div
        data-tauri-drag-region
        className="flex h-[30px] w-[260px] cursor-move items-center justify-center gap-3 rounded-full px-3 text-[12px] text-white tabular"
        style={{ background: `rgba(10,10,12,${Math.max(0.55, settings.opacity * 0.85)})`, border: "1px solid rgba(255,255,255,0.08)" }}
        title="Drag to move"
      >
        <span className="pointer-events-none flex items-center gap-1">
          <Cpu size={12} className="opacity-60" />
          {stats ? Math.round(stats.cpu) : "–"}%
        </span>
        <span className="pointer-events-none flex items-center gap-1">
          <MemoryStick size={12} className="opacity-60" />
          {stats ? Math.round(memPct) : "–"}%
        </span>
        {settings.showNet && stats && (
          <span className="pointer-events-none flex items-center gap-0.5 text-[11px] opacity-90">
            <ArrowDown size={11} color="#34d399" />
            {fmtSpeed(stats.netDown).replace(" ", "")}
            <ArrowUp size={11} color="#60a5fa" className="ml-1" />
            {fmtSpeed(stats.netUp).replace(" ", "")}
          </span>
        )}
        {b && (
          <span className="pointer-events-none flex items-center gap-1">
            <BatteryIcon percent={b.percent} charging={b.charging} plugged={b.plugged} size={18} />
            {Math.round(b.percent)}%
          </span>
        )}
      </div>
    </div>
  );
}
