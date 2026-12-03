import { Timer as TimerIcon } from "lucide-react";
import type { Stats } from "../lib/types";
import type { Settings } from "../lib/settings";
import { fmtClock, fmtTime } from "../lib/format";
import { useTimers } from "../hooks/useTimers";
import { BatteryIcon, Ring } from "./ui";

/** Heat scale: calm white, then amber, then red. */
const heat = (v: number) => (v > 85 ? "var(--red)" : v > 60 ? "var(--amber)" : "#fff");

/**
 * The closed notch, Dynamic Island "compact" style: a leading slot (battery), the centre
 * (a running timer or the clock) and a trailing slot (CPU + RAM rings). While charging,
 * a green hairline along the bottom edge shows the charge level.
 */
export default function CollapsedBar({ stats, settings, width, height }: { stats: Stats | null; settings: Settings; width: number; height: number }) {
  const timers = useTimers();
  const b = stats?.battery ?? null;
  const memPct = stats && stats.memTotal ? (stats.memUsed / stats.memTotal) * 100 : 0;
  const next = timers.next;
  const swRunning = timers.stopwatch.startedAt != null;
  const low = !!b && !b.plugged && b.percent <= settings.lowBattery;

  return (
    <div className="view view-in flex items-center justify-between px-[14px] text-[12px] text-white tabular" style={{ width, height }}>
      {/* leading: battery */}
      <div className="flex w-[84px] items-center gap-1.5">
        {b ? (
          <>
            <span className={b.charging ? "pulse-soft" : ""}>
              <BatteryIcon percent={b.percent} charging={b.charging} plugged={b.plugged} low={low} size={21} />
            </span>
            <span className="num text-[12.5px] font-semibold" style={{ color: b.charging ? "var(--green)" : low ? "var(--red)" : "#fff" }}>
              {Math.round(b.percent)}%
            </span>
          </>
        ) : (
          <span className="num font-medium text-white/70">{fmtTime(timers.now)}</span>
        )}
      </div>

      {/* centre: live activity, else the clock */}
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
        {next ? (
          <>
            <TimerIcon size={13} color="var(--violet)" strokeWidth={2.4} />
            <span className="num truncate text-[12.5px] font-semibold" style={{ color: "#d9a8f7" }}>{fmtClock(timers.left(next))}</span>
          </>
        ) : swRunning ? (
          <>
            <TimerIcon size={13} color="var(--blue)" strokeWidth={2.4} />
            <span className="num text-[12.5px] font-semibold" style={{ color: "#8cc2ff" }}>{fmtClock(timers.swElapsed())}</span>
          </>
        ) : b ? (
          <span className="num text-[12.5px] font-medium text-white/85">{fmtTime(timers.now)}</span>
        ) : null}
      </div>

      {/* trailing: CPU + RAM */}
      <div className="flex w-[84px] items-center justify-end gap-2.5">
        {stats && (
          <>
            <span className="flex items-center gap-1" title={`CPU ${Math.round(stats.cpu)}%`}>
              <Ring value={stats.cpu} color={heat(stats.cpu) === "#fff" ? "var(--blue)" : heat(stats.cpu)} />
              <span className="num font-semibold" style={{ color: heat(stats.cpu) }}>{Math.round(stats.cpu)}</span>
            </span>
            <span className="flex items-center gap-1" title={`Memory ${Math.round(memPct)}%`}>
              <Ring value={memPct} color={memPct > 90 ? "var(--red)" : "var(--violet)"} />
              <span className="num font-semibold" style={{ color: memPct > 90 ? "var(--red)" : "#fff" }}>{Math.round(memPct)}</span>
            </span>
          </>
        )}
      </div>

      {b?.charging && (
        <div className="charge-line" aria-hidden>
          <i style={{ width: `${b.percent}%` }} />
        </div>
      )}
    </div>
  );
}
