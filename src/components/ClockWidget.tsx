import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "../lib/bridge";
import { useSettings, type City, type ClockWidget as Widget } from "../lib/settings";
import { weatherInfo } from "../lib/weather";
import { zoneDiffHours, zoneName } from "../tabs/Timers";

/** Window size of each style, in logical px (src-tauri/src/widgets.rs uses the same numbers). */
export const WIDGET_SIZE = { analog: [380, 164], digital: [380, 164] } as const;

/**
 * One desktop clock widget (its own small transparent window, label "widget-<id>").
 * Drag it anywhere; the spot is saved per widget in localStorage (nb.widget.<id>).
 */
export default function ClockWidget({ id, demo }: { id: string; demo?: Widget }) {
  const { settings } = useSettings();
  const w = settings.widgets.find((x) => x.id === id) ?? demo;

  // save where it was dragged to (logical px, so it survives scale changes)
  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    let t: number | undefined;
    let un: (() => void) | undefined;
    void win
      .onMoved(({ payload }) => {
        clearTimeout(t);
        t = window.setTimeout(async () => {
          const scale = await win.scaleFactor();
          localStorage.setItem(`nb.widget.${id}`, JSON.stringify({ x: Math.round(payload.x / scale), y: Math.round(payload.y / scale) }));
        }, 400);
      })
      .then((u) => (un = u));
    return () => {
      clearTimeout(t);
      un?.();
    };
  }, [id]);

  if (!w) return null;
  return (
    <div
      className="clock-widget h-full w-full p-1"
      onMouseDown={(e) => {
        if (e.button === 0 && isTauri) void getCurrentWindow().startDragging();
      }}
      onContextMenu={(e) => e.preventDefault()}
      title="Drag to move"
    >
      <WidgetFace w={w} />
    </div>
  );
}

/** The card itself; also used, scaled down, for the previews in Settings. */
export function WidgetFace({ w }: { w: Widget }) {
  const now = useNow();
  const t = timeIn(w.zone, now);
  const temp = useCityTemp(w.zone);
  return w.style === "analog" ? <AnalogCard t={t} temp={temp} now={now} zone={w.zone} /> : <DigitalCard t={t} temp={temp} />;
}

/* ---------------- analog: clock face + month calendar ---------------- */

function AnalogCard({ t, temp, now, zone }: { t: ZoneTime; temp: Temp | null; now: number; zone: string }) {
  return (
    <div className="clock-card flex h-full items-center gap-5 pr-5 pl-3">
      <Face t={t} />
      <div className="flex min-w-0 flex-1 flex-col self-stretch py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-[0.08em] uppercase" style={{ color: "var(--w1)" }}>{t.month}</span>
          <TempTag temp={temp} />
        </div>
        <MonthGrid now={now} zone={zone} />
      </div>
    </div>
  );
}

function Face({ t }: { t: ZoneTime }) {
  const hourA = ((t.h % 12) + t.m / 60) * 30;
  const minA = (t.m + t.s / 60) * 6;
  const secA = t.s * 6;
  return (
    <svg viewBox="0 0 140 140" className="h-[140px] w-[140px] shrink-0" role="img" aria-label={`${t.city} ${t.hm} ${t.ampm}`}>
      <defs>
        <linearGradient id="peeko-hand" gradientUnits="userSpaceOnUse" x1="70" y1="82" x2="70" y2="16">
          <stop offset="0" stopColor="#7B1FFF" />
          <stop offset="1" stopColor="#5B8CFF" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="70" r="68" fill="#141416" />
      {Array.from({ length: 60 }, (_, i) =>
        i % 5 === 0 ? null : (
          <line key={i} x1="70" y1="5" x2="70" y2="8" stroke="#fff" strokeOpacity="0.28" strokeWidth="1" strokeLinecap="round" transform={`rotate(${i * 6} 70 70)`} />
        ),
      )}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const a = (n * 30 * Math.PI) / 180;
        return (
          <text key={n} x={70 + Math.sin(a) * 52} y={70 - Math.cos(a) * 52 + 4.5} textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff" fillOpacity="0.92">
            {n}
          </text>
        );
      })}
      <text x="70" y="99" textAnchor="middle" fontSize="8.5" fontWeight="700" letterSpacing="0.8" fill="#fff" fillOpacity="0.5">
        {t.city.toUpperCase()}
      </text>
      <line x1="70" y1="70" x2="70" y2="38" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" transform={`rotate(${hourA} 70 70)`} />
      <line x1="70" y1="70" x2="70" y2="22" stroke="#fff" strokeWidth="3" strokeLinecap="round" transform={`rotate(${minA} 70 70)`} />
      <line x1="70" y1="82" x2="70" y2="16" stroke="url(#peeko-hand)" strokeWidth="1.5" strokeLinecap="round" transform={`rotate(${secA} 70 70)`} />
      <circle cx="70" cy="70" r="3.6" fill="#fff" />
      <circle cx="70" cy="70" r="1.6" fill="#6A3BFF" />
    </svg>
  );
}

/** This month in the widget's city, today ringed in white. */
function MonthGrid({ now, zone }: { now: number; zone: string }) {
  const tz = zone === "local" ? undefined : zone;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now).map((x) => [x.type, x.value]));
  const y = Number(p.year);
  const m = Number(p.month) - 1;
  const today = Number(p.day);
  const first = (new Date(y, m, 1).getDay() + 6) % 7; // Monday first
  const days = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="mt-1.5 grid flex-1 grid-cols-7 content-start gap-x-0.5 text-center tabular" aria-hidden>
      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
        <span key={i} className="text-[8.5px] leading-[14px] font-semibold" style={{ color: "var(--w3)" }}>{d}</span>
      ))}
      {cells.map((d, i) => (
        <span key={i} className="flex h-[15px] items-center justify-center">
          {d && (
            <span
              className="grid h-[15px] min-w-[15px] place-items-center rounded-full text-[9.5px] font-medium"
              style={d === today ? { background: "#fff", color: "#000", fontWeight: 700 } : { color: "var(--w2)" }}
            >
              {d}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/* ---------------- digital: big time + date and weather ---------------- */

function DigitalCard({ t, temp }: { t: ZoneTime; temp: Temp | null }) {
  return (
    <div className="clock-card flex h-full items-center justify-between gap-3 pr-5 pl-6">
      <div className="num flex items-start leading-none" style={{ color: "var(--w1)" }}>
        <span className="text-[86px] font-semibold tracking-[-0.045em]">{t.hm}</span>
        <span className="mt-2.5 ml-1.5 text-[13px] font-bold" style={{ color: "var(--w3)" }}>{t.ampm}</span>
      </div>
      <div className="flex min-w-[96px] flex-col items-start gap-2.5 py-1">
        <span className="num text-[22px] leading-none font-semibold" style={{ color: "var(--w1)" }}>{t.dayShort}</span>
        {temp ? (
          <span className="num flex items-center gap-1.5 text-[22px] leading-none font-semibold" style={{ color: "var(--w1)" }}>
            <temp.Icon size={17} strokeWidth={2.2} style={{ color: "var(--w2)" }} />
            {temp.value}
          </span>
        ) : (
          <span className="text-[22px] leading-none font-semibold" style={{ color: "var(--w3)" }}>--°</span>
        )}
        <span className="flex max-w-[120px] items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.06em] uppercase" style={{ color: "var(--w3)" }}>
          <span className="truncate">{t.city}</span>
          <span className="shrink-0 tracking-normal normal-case">{t.offsetShort}</span>
        </span>
      </div>
    </div>
  );
}

function TempTag({ temp }: { temp: Temp | null }) {
  if (!temp) return <span className="text-[11px] font-semibold" style={{ color: "var(--w3)" }}>--°</span>;
  return (
    <span className="flex items-center gap-1 text-[12px] font-semibold tabular" style={{ color: "var(--w1)" }} title={temp.label}>
      <temp.Icon size={13} strokeWidth={2.2} style={{ color: "var(--w2)" }} />
      {temp.value}
    </span>
  );
}

/* ---------------- temperature in the widget's city ---------------- */

/** Rough city centres for the time zones in the list (enough for a temperature). */
const ZONE_COORDS: Record<string, [number, number]> = {
  "Asia/Karachi": [24.86, 67.01],
  "Asia/Dubai": [25.2, 55.27],
  "Asia/Riyadh": [24.71, 46.68],
  "Asia/Qatar": [25.29, 51.53],
  "Asia/Kolkata": [28.61, 77.21],
  "Asia/Dhaka": [23.81, 90.41],
  "Asia/Kabul": [34.56, 69.21],
  "Asia/Tehran": [35.69, 51.39],
  "Europe/Istanbul": [41.01, 28.98],
  "Asia/Shanghai": [39.9, 116.4],
  "Asia/Singapore": [1.35, 103.82],
  "Asia/Kuala_Lumpur": [3.14, 101.69],
  "Asia/Tokyo": [35.68, 139.69],
  "Australia/Sydney": [-33.87, 151.21],
  "Europe/London": [51.51, -0.13],
  "Europe/Paris": [48.86, 2.35],
  "Europe/Berlin": [52.52, 13.4],
  "Europe/Moscow": [55.76, 37.62],
  "Africa/Cairo": [30.04, 31.24],
  "Africa/Johannesburg": [-26.2, 28.05],
  "America/New_York": [40.71, -74.01],
  "America/Chicago": [41.88, -87.63],
  "America/Denver": [39.74, -104.99],
  "America/Los_Angeles": [34.05, -118.24],
  "America/Toronto": [43.65, -79.38],
  "America/Sao_Paulo": [-23.55, -46.63],
};

interface Temp {
  value: string;
  label: string;
  Icon: ReturnType<typeof weatherInfo>["Icon"];
}

const TEMP_MAX_AGE = 30 * 60 * 1000;

/** Current temperature where the widget's city is ("local" uses the Weather tab's city). Cached 30 min per place. */
function useCityTemp(zone: string): Temp | null {
  const { settings } = useSettings();
  const place: City | null =
    zone === "local" ? settings.city : ZONE_COORDS[zone] ? { name: zone, lat: ZONE_COORDS[zone][0], lon: ZONE_COORDS[zone][1] } : null;
  const unit = settings.tempUnit;
  const key = place ? `nb.wtemp.${place.lat.toFixed(2)},${place.lon.toFixed(2)},${unit}` : "";
  const [raw, setRaw] = useState<{ at: number; temp: number; code: number; isDay: boolean } | null>(() => readTemp(key));

  useEffect(() => {
    if (!place) {
      setRaw(null);
      return;
    }
    let dead = false;
    const load = async () => {
      const cached = readTemp(key);
      if (cached) setRaw(cached);
      if (cached && Date.now() - cached.at < TEMP_MAX_AGE) return;
      try {
        const q = new URLSearchParams({
          latitude: String(place.lat),
          longitude: String(place.lon),
          current: "temperature_2m,weather_code,is_day",
          temperature_unit: unit === "f" ? "fahrenheit" : "celsius",
        });
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
        if (!r.ok) return;
        const c = (await r.json()).current;
        const v = { at: Date.now(), temp: c.temperature_2m, code: c.weather_code, isDay: c.is_day === 1 };
        localStorage.setItem(key, JSON.stringify(v));
        if (!dead) setRaw(v);
      } catch {
        /* offline: keep the last value */
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 10 * 60 * 1000);
    return () => {
      dead = true;
      clearInterval(id);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!raw) return null;
  const info = weatherInfo(raw.code, raw.isDay);
  return { value: `${Math.round(raw.temp)}°`, label: info.label, Icon: info.Icon };
}

function readTemp(key: string) {
  if (!key) return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as { at: number; temp: number; code: number; isDay: boolean } | null;
  } catch {
    return null;
  }
}

/* ---------------- time ---------------- */

export interface ZoneTime {
  city: string;
  h: number;
  m: number;
  s: number;
  hm: string;
  ampm: string;
  /** "THU 3" */
  dayShort: string;
  /** "DECEMBER" */
  month: string;
  /** "+5h", "" for the same time */
  offsetShort: string;
}

/** "local" means this PC's own time. */
export function timeIn(zone: string, now: number): ZoneTime {
  const tz = zone === "local" ? undefined : zone;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: false, weekday: "short", day: "numeric", month: "long" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const h = Number(parts.hour) % 24;
  const m = Number(parts.minute);
  const s = Number(parts.second);
  const diff = zone === "local" ? 0 : zoneDiffHours(zone, now);
  return {
    city: zone === "local" ? "Local" : zoneName(zone),
    h,
    m,
    s,
    hm: `${h % 12 || 12}:${String(m).padStart(2, "0")}`,
    ampm: h < 12 ? "AM" : "PM",
    dayShort: `${String(parts.weekday).toUpperCase()} ${parts.day}`,
    month: String(parts.month),
    offsetShort: diff === 0 ? "" : `${diff > 0 ? "+" : ""}${Number.isInteger(diff) ? diff : diff.toFixed(1)}h`,
  };
}

/** Ticks once a second, on the second. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: number;
    const tick = () => {
      setNow(Date.now());
      id = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    id = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => clearTimeout(id);
  }, []);
  return now;
}
