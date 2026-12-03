import { useState } from "react";
import { Flag, Globe, Pause, Play, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useTimers, type Timer } from "../hooks/useTimers";
import { useSettings } from "../lib/settings";
import { fmtClock, fmtStopwatch } from "../lib/format";
import { Card, IconButton } from "../components/ui";

const QUICK = [1, 5, 10, 15, 25, 30, 45, 60];

export const ZONES: [string, string][] = [
  ["Asia/Karachi", "Karachi"],
  ["Asia/Dubai", "Dubai"],
  ["Asia/Riyadh", "Riyadh"],
  ["Asia/Qatar", "Doha"],
  ["Asia/Kolkata", "Delhi"],
  ["Asia/Dhaka", "Dhaka"],
  ["Asia/Kabul", "Kabul"],
  ["Asia/Tehran", "Tehran"],
  ["Europe/Istanbul", "Istanbul"],
  ["Asia/Shanghai", "Beijing"],
  ["Asia/Singapore", "Singapore"],
  ["Asia/Kuala_Lumpur", "Kuala Lumpur"],
  ["Asia/Tokyo", "Tokyo"],
  ["Australia/Sydney", "Sydney"],
  ["Europe/London", "London"],
  ["Europe/Paris", "Paris"],
  ["Europe/Berlin", "Berlin"],
  ["Europe/Moscow", "Moscow"],
  ["Africa/Cairo", "Cairo"],
  ["Africa/Johannesburg", "Johannesburg"],
  ["America/New_York", "New York"],
  ["America/Chicago", "Chicago"],
  ["America/Denver", "Denver"],
  ["America/Los_Angeles", "Los Angeles"],
  ["America/Toronto", "Toronto"],
  ["America/Sao_Paulo", "São Paulo"],
  ["UTC", "UTC"],
];
export const zoneName = (z: string) => ZONES.find((x) => x[0] === z)?.[1] ?? z.split("/").pop()!.replace(/_/g, " ");

/** Hours between a time zone and this PC (e.g. +1, -10, 0.5). */
export function zoneDiffHours(z: string, now: number) {
  const d = new Date(now);
  const there = new Date(d.toLocaleString("en-US", { timeZone: z })).getTime();
  const here = new Date(d.toLocaleString("en-US")).getTime();
  return Math.round((there - here) / 60000) / 60;
}

/** "5" -> 5 min, "1:30" -> 1 min 30 s, "1:00:00" -> 1 h */
function parseDuration(s: string): number | null {
  const parts = s.trim().split(":").map((p) => Number(p));
  if (!parts.length || parts.some((n) => !isFinite(n) || n < 0)) return null;
  let secs = 0;
  if (parts.length === 1) secs = parts[0] * 60;
  else if (parts.length === 2) secs = parts[0] * 60 + parts[1];
  else if (parts.length === 3) secs = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else return null;
  return secs > 0 ? secs * 1000 : null;
}

export default function Timers() {
  const t = useTimers();
  const [name, setName] = useState("");
  const [custom, setCustom] = useState("");

  const addCustom = () => {
    const ms = parseDuration(custom);
    if (!ms) return;
    t.add(name, ms);
    setName("");
    setCustom("");
  };

  return (
    <div className="grid h-full grid-cols-[1.35fr_1fr_1fr] gap-3">
      {/* ---------- timers ---------- */}
      <Card className="flex min-h-0 flex-col" title="Timers" right={<span className="normal-case">{t.timers.filter((x) => x.endAt).length} running</span>}>
        <div className="flex gap-1.5">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" className="field min-w-0 flex-1 py-1.5 text-[12px]" />
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCustom()}
            placeholder="min / m:ss"
            className="field w-[86px] px-2 py-1.5 text-[12px] tabular"
          />
          <IconButton title="Add timer" onClick={addCustom}>
            <Plus size={15} />
          </IconButton>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {QUICK.map((m) => (
            <button
              key={m}
              type="button"
              className="rounded-lg px-2 py-0.5 text-[11.5px] transition-colors hover:bg-[var(--card-2)]"
              style={{ background: "var(--card)" }}
              onClick={() => {
                t.add(name || `${m} min`, m * 60_000);
                setName("");
              }}
            >
              {m < 60 ? `${m}m` : "1h"}
            </button>
          ))}
        </div>
        <div className="scroll mt-2 -mr-1.5 min-h-0 flex-1 pr-1.5">
          {t.timers.length === 0 ? (
            <div className="pt-6 text-center text-[12px]" style={{ color: "var(--muted)" }}>
              Add as many timers as you like.
              <br />
              They keep running when the notch is closed.
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {t.timers.map((x) => (
                <TimerRow key={x.id} x={x} />
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* ---------- stopwatch ---------- */}
      <Stopwatch />

      {/* ---------- world clocks ---------- */}
      <WorldClocks now={t.now} />
    </div>
  );
}

function TimerRow({ x }: { x: Timer }) {
  const t = useTimers();
  const left = t.left(x);
  const running = !!x.endAt;
  const frac = x.duration ? 1 - left / x.duration : 0;
  const color = x.done ? "var(--violet)" : running ? "var(--green)" : "var(--muted)";
  return (
    <li className="rounded-xl p-2" style={{ background: x.done ? "color-mix(in srgb, var(--violet) 18%, transparent)" : "var(--card)" }}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11.5px]" style={{ color: "var(--muted)" }}>{x.name}</div>
          <div className="text-[20px] leading-tight font-semibold tabular" style={{ color: x.done ? "var(--violet)" : "var(--text)" }}>
            {x.done ? "Done" : fmtClock(left)}
          </div>
        </div>
        {running ? (
          <IconButton title="Pause" onClick={() => t.pause(x.id)}><Pause size={14} /></IconButton>
        ) : (
          <IconButton title={x.done ? "Restart" : "Start"} onClick={() => t.start(x.id)}><Play size={14} /></IconButton>
        )}
        <IconButton title="Reset" onClick={() => t.reset(x.id)}><RotateCcw size={13} /></IconButton>
        <IconButton title="Delete" onClick={() => t.remove(x.id)}><Trash2 size={13} /></IconButton>
      </div>
      <div className="mt-1.5 h-[3px] overflow-hidden rounded-full" style={{ background: "var(--card-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, frac * 100)}%`, background: color, transition: "width .25s linear" }} />
      </div>
    </li>
  );
}

function Stopwatch() {
  const t = useTimers();
  const running = t.stopwatch.startedAt != null;
  const elapsed = t.swElapsed();
  const laps = t.stopwatch.laps;
  return (
    <Card className="flex min-h-0 flex-col" title="Stopwatch">
      <div className="py-2 text-center text-[30px] font-semibold tabular">{fmtStopwatch(elapsed)}</div>
      <div className="flex justify-center gap-2">
        <button type="button" className="btn text-[12px]" style={running ? undefined : { background: "color-mix(in srgb, var(--green) 25%, transparent)", color: "var(--green)" }} onClick={running ? t.swPause : t.swStart}>
          {running ? <Pause size={13} /> : <Play size={13} />}
          {running ? "Pause" : elapsed ? "Resume" : "Start"}
        </button>
        {running ? (
          <button type="button" className="btn text-[12px]" onClick={t.swLap}><Flag size={13} /> Lap</button>
        ) : (
          <button type="button" className="btn text-[12px]" onClick={t.swReset} disabled={!elapsed}><RotateCcw size={13} /> Reset</button>
        )}
      </div>
      <ul className="scroll mt-3 min-h-0 flex-1 text-[12px] tabular">
        {laps.map((l, k) => {
          const prev = laps[k + 1] ?? 0;
          return (
            <li key={k} className="flex justify-between border-b py-1" style={{ borderColor: "var(--line)" }}>
              <span style={{ color: "var(--muted)" }}>Lap {laps.length - k}</span>
              <span style={{ color: "var(--muted)" }}>+{fmtStopwatch(l - prev)}</span>
              <span>{fmtStopwatch(l)}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function WorldClocks({ now }: { now: number }) {
  const { settings, update } = useSettings();
  const [adding, setAdding] = useState(false);
  const zones = settings.worldClocks;
  const localOffset = -new Date(now).getTimezoneOffset();

  const offsetOf = (tz: string) => {
    const d = new Date(now);
    const s = d.toLocaleString("en-US", { timeZone: tz });
    return Math.round((new Date(s).getTime() - new Date(d.toLocaleString("en-US")).getTime()) / 60000) + localOffset;
  };

  return (
    <Card
      className="flex min-h-0 flex-col"
      title={<><Globe size={12} /> World clocks</>}
      right={
        <IconButton title="Add a city" onClick={() => setAdding(!adding)}>
          {adding ? <X size={13} /> : <Plus size={14} />}
        </IconButton>
      }
    >
      {adding && (
        <select
          className="field mb-2 w-full py-1.5 text-[12px]"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value && !zones.includes(e.target.value)) update({ worldClocks: [...zones, e.target.value] });
            setAdding(false);
          }}
        >
          <option value="" disabled>Choose a city…</option>
          {ZONES.filter(([z]) => !zones.includes(z)).map(([z, n]) => (
            <option key={z} value={z}>{n}</option>
          ))}
        </select>
      )}
      <ul className="scroll -mr-1.5 min-h-0 flex-1 pr-1.5">
        {zones.map((z) => {
          const diff = (offsetOf(z) - localOffset) / 60;
          const hour = Number(new Date(now).toLocaleString("en-US", { timeZone: z, hour: "numeric", hour12: false }));
          const night = hour < 6 || hour >= 19;
          return (
            <li key={z} className="group flex items-center justify-between border-b py-1.5" style={{ borderColor: "var(--line)" }}>
              <div className="min-w-0">
                <div className="truncate text-[12.5px]">{zoneName(z)}</div>
                <div className="text-[10.5px]" style={{ color: "var(--muted)" }}>
                  {diff === 0 ? "Same as you" : `${diff > 0 ? "+" : ""}${Number.isInteger(diff) ? diff : diff.toFixed(1)} h`}
                  {night ? " · night" : ""}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[14px] font-semibold whitespace-nowrap tabular">
                  {new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: z })}
                </span>
                <button type="button" className="opacity-0 transition-opacity group-hover:opacity-100" title="Remove" onClick={() => update({ worldClocks: zones.filter((x) => x !== z) })} style={{ color: "var(--muted)" }}>
                  <X size={12} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
