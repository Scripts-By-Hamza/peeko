import { useState } from "react";
import { Droplets, MapPin, RefreshCw, Search, Thermometer, Wind } from "lucide-react";
import { useSettings, type City } from "../lib/settings";
import { searchCity, useWeather, weatherInfo } from "../lib/weather";
import { timeAgo } from "../lib/format";
import { Card, IconButton, Segmented } from "../components/ui";

export default function Weather() {
  const { settings, update } = useSettings();
  const [changing, setChanging] = useState(false);
  const { data, error, loading, refresh } = useWeather(settings.city, settings.tempUnit);

  if (!settings.city || changing) {
    return (
      <CityPicker
        onPick={(c) => {
          update({ city: c });
          setChanging(false);
        }}
        onCancel={settings.city ? () => setChanging(false) : undefined}
      />
    );
  }

  if (!data) {
    return (
      <div className="grid h-full place-items-center text-[12px]" style={{ color: error ? "var(--amber)" : "var(--muted)" }}>
        {error ? `${error}. Check your internet and try again.` : "Loading weather…"}
      </div>
    );
  }

  const cur = weatherInfo(data.current.code, data.current.isDay);
  const windUnit = settings.tempUnit === "f" ? "km/h" : "km/h";

  return (
    <div className="grid h-full grid-cols-[1.25fr_1fr] grid-rows-[auto_1fr] gap-3">
      {/* ---------- now ---------- */}
      <Card className="flex flex-col">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setChanging(true)} className="flex items-center gap-1 rounded-lg px-1 text-[13px] font-medium hover:bg-[var(--card-2)]" title="Change city">
            <MapPin size={13} /> {settings.city.name}
            <span className="font-normal" style={{ color: "var(--muted)" }}>{settings.city.country ? `, ${settings.city.country}` : ""}</span>
          </button>
          <div className="flex items-center gap-1">
            <Segmented value={settings.tempUnit} options={[["c", "°C"], ["f", "°F"]]} onChange={(v) => update({ tempUnit: v })} />
            <IconButton title={`Updated ${timeAgo(data.fetchedAt)}. Refresh`} onClick={refresh}>
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </IconButton>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <cur.Icon size={64} color={cur.color} strokeWidth={1.5} />
          <div>
            <div className="text-[52px] leading-none font-semibold tabular">{Math.round(data.current.temp)}°</div>
            <div className="mt-1 text-[13px]">{cur.label}</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
          <Stat icon={<Thermometer size={13} />} label="Feels like" value={`${Math.round(data.current.feels)}°`} />
          <Stat icon={<Droplets size={13} />} label="Humidity" value={`${Math.round(data.current.humidity)}%`} />
          <Stat icon={<Wind size={13} />} label="Wind" value={`${Math.round(data.current.wind)} ${windUnit}`} />
        </div>
        <div className="mt-2 text-[12px] tabular" style={{ color: "var(--muted)" }}>
          Today: high {Math.round(data.today.max)}° · low {Math.round(data.today.min)}°
        </div>
      </Card>

      {/* ---------- next days ---------- */}
      <Card className="row-span-2 flex min-h-0 flex-col" title="Next 5 days">
        <ul className="flex flex-1 flex-col justify-around">
          {data.daily.slice(1, 6).map((d) => {
            const w = weatherInfo(d.code, true);
            return (
              <li key={d.date} className="flex items-center gap-3 border-b py-2 last:border-0" style={{ borderColor: "var(--line)" }}>
                <span className="w-[74px] text-[12.5px]">{new Date(d.date + "T12:00").toLocaleDateString([], { weekday: "short", day: "numeric" })}</span>
                <w.Icon size={20} color={w.color} />
                <span className="flex-1 truncate text-[11.5px]" style={{ color: "var(--muted)" }}>{w.label}</span>
                <span className="text-[13px] font-semibold tabular">{Math.round(d.max)}°</span>
                <span className="w-7 text-right text-[12px] tabular" style={{ color: "var(--muted)" }}>{Math.round(d.min)}°</span>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* ---------- hourly ---------- */}
      <Card className="min-h-0" title="Next 12 hours">
        <div className="flex justify-between">
          {data.hourly.map((h, k) => {
            const w = weatherInfo(h.code, h.isDay);
            return (
              <div key={h.time} className="flex flex-col items-center gap-1.5 text-[11px]">
                <span style={{ color: "var(--muted)" }}>{k === 0 ? "Now" : new Date(h.time).toLocaleTimeString([], { hour: "numeric" })}</span>
                <w.Icon size={17} color={w.color} />
                <span className="font-semibold tabular">{Math.round(h.temp)}°</span>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl p-2" style={{ background: "var(--card)" }}>
      <div className="flex items-center gap-1 text-[10.5px]" style={{ color: "var(--muted)" }}>{icon}{label}</div>
      <div className="mt-0.5 text-[14px] font-semibold tabular">{value}</div>
    </div>
  );
}

function CityPicker({ onPick, onCancel }: { onPick: (c: City) => void; onCancel?: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<City[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await searchCity(q.trim());
      setResults(r);
      if (!r.length) setErr("No city found with that name.");
    } catch {
      setErr("Search failed. Check your internet.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-[420px] flex-col justify-center gap-3">
      <div className="text-center">
        <div className="text-[16px] font-semibold">Where are you?</div>
        <div className="text-[12px]" style={{ color: "var(--muted)" }}>Type your city once. Weather is free from Open-Meteo.</div>
      </div>
      <div className="flex gap-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="e.g. Lahore" className="field flex-1" />
        <button type="button" className="btn" onClick={search}>
          <Search size={14} className={busy ? "animate-pulse" : ""} /> Search
        </button>
      </div>
      {err && <div className="text-center text-[12px]" style={{ color: "var(--amber)" }}>{err}</div>}
      <ul className="flex flex-col gap-1">
        {results.map((c) => (
          <li key={`${c.lat},${c.lon}`}>
            <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--card-2)]" style={{ background: "var(--card)" }}>
              <MapPin size={13} style={{ color: "var(--muted)" }} />
              <span className="font-medium">{c.name}</span>
              <span className="truncate text-[12px]" style={{ color: "var(--muted)" }}>{[c.admin, c.country].filter(Boolean).join(", ")}</span>
            </button>
          </li>
        ))}
      </ul>
      {onCancel && (
        <button type="button" className="text-[12px] underline" style={{ color: "var(--muted)" }} onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );
}
