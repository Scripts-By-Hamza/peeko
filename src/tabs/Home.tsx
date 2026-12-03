import { ArrowDown, ArrowUp, BatteryCharging, Cpu, Globe, HardDrive, MemoryStick, Moon, Zap } from "lucide-react";
import type { Stats } from "../lib/types";
import { useSettings } from "../lib/settings";
import { fmtBytes, fmtDuration, fmtSpeed, fmtTime } from "../lib/format";
import { useWeather, weatherInfo } from "../lib/weather";
import { batteryLabel, timeToFull, type ChargeSession } from "../hooks/useBattery";
import { useNow } from "../hooks/useStats";
import { BatteryIcon, Card, Meter, Sparkline } from "../components/ui";
import type { TabId } from "../components/Notch";
import { zoneDiffHours, zoneName } from "./Timers";

export default function Home({ stats, history, session, go }: { stats: Stats | null; history: { cpu: number[]; mem: number[] }; session: ChargeSession | null; go: (t: TabId) => void }) {
  const { settings } = useSettings();
  const now = useNow(1000);
  const b = stats?.battery ?? null;
  const memPct = stats && stats.memTotal ? (stats.memUsed / stats.memTotal) * 100 : 0;
  const { data: weather } = useWeather(settings.features.weather ? settings.city : null, settings.tempUnit);

  return (
    <div className="stagger grid h-full grid-cols-3 grid-rows-[1fr_auto] gap-2.5">
      {/* ---------- battery + charging session ---------- */}
      <div className="col-span-2 flex min-h-0 flex-col gap-2.5">
        {b ? <BatteryCard stats={stats!} session={session} low={settings.lowBattery} full={settings.fullBattery} /> : (
          <Card className="flex flex-col justify-center" title={<><BatteryCharging size={12} /> Power</>}>
            <div className="text-[15px]">No battery found</div>
            <div className="text-[12px]" style={{ color: "var(--muted)" }}>This PC runs on mains power.</div>
          </Card>
        )}
        {settings.features.timers && <WorldStrip zones={settings.worldClocks} now={now} go={go} />}
      </div>

      {/* ---------- clock + weather ---------- */}
      <Card className="flex flex-col justify-between">
        <div>
          <div className="num text-[38px] leading-none font-semibold">{fmtTime(now)}</div>
          <div className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>
            {new Date(now).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
          </div>
        </div>
        {settings.features.weather && (
          <button type="button" onClick={() => go("weather")} className="-mx-1 mt-3 flex items-center gap-2.5 rounded-xl p-2 text-left transition-[background-color,transform] duration-150 hover:bg-[var(--card)] active:scale-[0.98]">
            {weather ? (
              (() => {
                const w = weatherInfo(weather.current.code, weather.current.isDay);
                return (
                  <>
                    <w.Icon size={30} color={w.color} />
                    <div className="min-w-0">
                      <div className="num text-[20px] leading-tight font-semibold">{Math.round(weather.current.temp)}°</div>
                      <div className="truncate text-[11px]" style={{ color: "var(--muted)" }}>
                        {w.label} · {settings.city?.name}
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <span className="text-[12px]" style={{ color: "var(--muted)" }}>
                {settings.city ? "Loading weather…" : "Set your city for weather →"}
              </span>
            )}
          </button>
        )}
      </Card>

      {/* ---------- CPU ---------- */}
      <Card title={<><Cpu size={12} /> Processor</>}>
        <Figure value={stats ? Math.round(stats.cpu) : null} color={stats && stats.cpu > 85 ? "var(--red)" : "var(--text)"} />
        <Sparkline values={history.cpu} color="var(--blue)" height={34} className="mt-1.5" />
      </Card>

      {/* ---------- RAM ---------- */}
      <Card title={<><MemoryStick size={12} /> Memory</>} right={<span className="tabular normal-case tracking-normal">{stats ? `${fmtBytes(stats.memUsed)} / ${fmtBytes(stats.memTotal)}` : ""}</span>}>
        <Figure value={stats ? Math.round(memPct) : null} color={memPct > 90 ? "var(--red)" : "var(--text)"} />
        <Sparkline values={history.mem} color="var(--violet)" height={34} className="mt-1.5" />
      </Card>

      {/* ---------- network + disk ---------- */}
      <Card title={settings.showNet ? "Network" : "Storage"}>
        <div className="flex flex-col gap-2 text-[12px] tabular">
          {settings.showNet && stats && (
            <div className="flex justify-between">
              <span className="flex items-center gap-1"><ArrowDown size={13} color="var(--green)" />{fmtSpeed(stats.netDown)}</span>
              <span className="flex items-center gap-1"><ArrowUp size={13} color="var(--blue)" />{fmtSpeed(stats.netUp)}</span>
            </div>
          )}
          {settings.showDisk && stats && stats.diskTotal > 0 && (
            <div>
              <div className="mb-1 flex justify-between" style={{ color: "var(--muted)" }}>
                <span className="flex items-center gap-1"><HardDrive size={12} /> System drive</span>
                <span>{fmtBytes(stats.diskTotal - stats.diskUsed, 0)} free</span>
              </div>
              <Meter value={(stats.diskUsed / stats.diskTotal) * 100} color={stats.diskUsed / stats.diskTotal > 0.9 ? "var(--red)" : "var(--amber)"} />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function BatteryCard({ stats, session, low, full }: { stats: Stats; session: ChargeSession | null; low: number; full: number }) {
  const b = stats.battery!;
  const toFull = timeToFull(b, session);
  const pct = Math.round(b.percent);
  const color = b.charging || (b.plugged && b.full) ? "var(--green)" : !b.plugged && b.percent <= low ? "var(--red)" : "var(--text)";

  return (
    <Card className="flex flex-col" title={<><BatteryCharging size={12} /> Battery</>} right={b.watts ? <span className="num flex items-center gap-1 normal-case tracking-normal" style={{ color: b.charging ? "var(--green)" : undefined }}><Zap size={11} />{b.watts.toFixed(1)} W</span> : undefined}>
      <div className="flex items-end gap-4">
        <div className="flex items-center gap-3">
          <span style={{ color: "var(--text)" }}>
            <BatteryIcon percent={b.percent} charging={b.charging} plugged={b.plugged} low={!b.plugged && b.percent <= low} size={46} />
          </span>
          <span className="num text-[48px] leading-none font-semibold" style={{ color }}>
            {pct}
            <span className="ml-0.5 text-[22px] font-medium opacity-70">%</span>
          </span>
        </div>
        <div className="pb-1">
          <div className="text-[13.5px] font-semibold">{batteryLabel(b)}</div>
          <div className="text-[12px]" style={{ color: "var(--muted)" }}>
            {b.plugged
              ? b.full
                ? "You can unplug"
                : toFull
                  ? `Full in ${fmtDuration(toFull)}`
                  : "Estimating time to full…"
              : b.secsToEmpty
                ? `${fmtDuration(b.secsToEmpty)} left`
                : "Estimating time left…"}
          </div>
        </div>
      </div>

      <div className="mt-3">
        <Meter value={b.percent} color={color === "var(--text)" ? "var(--blue)" : color} sheen={b.charging} height={8} />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {b.charging ? (
          <>
            <Stat label="Charge rate" value={b.watts ? `${b.watts.toFixed(1)} W` : "–"} />
            <Stat label="Full at" value={toFull ? fmtTime(Date.now() + toFull * 1000) : "–"} />
            <Stat label="Full alert" value={`${full}%`} />
          </>
        ) : (
          <>
            <Stat label="Power draw" value={b.watts ? `${b.watts.toFixed(1)} W` : "–"} />
            <Stat label={b.plugged ? "Status" : "Time left"} value={b.plugged ? (b.full ? "Full" : "Not charging") : b.secsToEmpty ? fmtDuration(b.secsToEmpty) : "–"} />
            <Stat label="Low alert" value={`${low}%`} />
          </>
        )}
      </div>
    </Card>
  );
}

/** A big percentage figure for the stat cards. */
function Figure({ value, color }: { value: number | null; color: string }) {
  return (
    <div className="num text-[26px] leading-none font-semibold" style={{ color }}>
      {value ?? "–"}
      <span className="ml-0.5 text-[14px] font-medium opacity-60">%</span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl px-2.5 py-2" style={{ background: "var(--well)" }}>
      <div className="text-[10.5px] font-medium" style={{ color: "var(--muted)" }}>{label}</div>
      <div className="num mt-0.5 text-[15px] font-semibold">{value}</div>
    </div>
  );
}

/** The world clocks saved in the Timers tab, as a row of tiles. */
function WorldStrip({ zones, now, go }: { zones: string[]; now: number; go: (t: TabId) => void }) {
  return (
    <Card
      className="flex min-h-0 flex-1 flex-col"
      title={<><Globe size={12} /> World clocks</>}
      right={
        <button type="button" onClick={() => go("timers")} className="normal-case tracking-normal transition-colors hover:text-[var(--text)]">
          {zones.length ? "Edit" : "Add"}
        </button>
      }
    >
      {zones.length ? (
        <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-4 gap-2 overflow-hidden">
          {zones.slice(0, 8).map((z) => {
            const diff = zoneDiffHours(z, now);
            const hour = Number(new Date(now).toLocaleString("en-US", { timeZone: z, hour: "numeric", hour12: false }));
            const night = hour < 6 || hour >= 19;
            return (
              <div key={z} className="flex min-w-0 flex-col justify-center rounded-xl px-2.5 py-2" style={{ background: "var(--well)" }}>
                <div className="flex items-center gap-1 truncate text-[11.5px] font-medium" style={{ color: "var(--muted)" }}>
                  {night && <Moon size={10} className="shrink-0" />}
                  <span className="truncate">{zoneName(z)}</span>
                </div>
                <div className="num mt-0.5 text-[17px] leading-tight font-semibold whitespace-nowrap">
                  {new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: z })}
                </div>
                <div className="text-[10.5px] tabular" style={{ color: "var(--faint)" }}>
                  {diff === 0 ? "Same as you" : `${diff > 0 ? "+" : ""}${Number.isInteger(diff) ? diff : diff.toFixed(1)} h`}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 items-center text-[12px]" style={{ color: "var(--muted)" }}>
          Add cities in the Timers tab to see their time here.
        </div>
      )}
    </Card>
  );
}
