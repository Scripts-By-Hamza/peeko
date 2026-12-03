// Weather from Open-Meteo (free, no API key).
import { useEffect, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { City } from "./settings";

export interface Weather {
  fetchedAt: number;
  key: string;
  current: { temp: number; feels: number; humidity: number; wind: number; code: number; isDay: boolean; time: string };
  today: { max: number; min: number };
  hourly: { time: string; temp: number; code: number; isDay: boolean }[];
  daily: { date: string; max: number; min: number; code: number }[];
}

const CACHE_KEY = "nb.weather";
const MAX_AGE = 30 * 60 * 1000;

export async function searchCity(q: string): Promise<City[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Search failed");
  const j = await r.json();
  return (j.results ?? []).map((x: Record<string, unknown>) => ({
    name: x.name as string,
    lat: x.latitude as number,
    lon: x.longitude as number,
    country: x.country as string | undefined,
    admin: x.admin1 as string | undefined,
  }));
}

export async function fetchWeather(city: City, unit: "c" | "f"): Promise<Weather> {
  const p = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    hourly: "temperature_2m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: "6",
    temperature_unit: unit === "f" ? "fahrenheit" : "celsius",
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`);
  if (!r.ok) throw new Error("Weather unavailable");
  const j = await r.json();
  const cur = j.current;
  const nowHour = String(cur.time).slice(0, 13); // "2026-12-03T14"
  const times: string[] = j.hourly.time;
  let start = times.findIndex((t) => t.slice(0, 13) >= nowHour);
  if (start < 0) start = 0;
  const hourly = times.slice(start, start + 12).map((t, k) => ({
    time: t,
    temp: j.hourly.temperature_2m[start + k],
    code: j.hourly.weather_code[start + k],
    isDay: j.hourly.is_day[start + k] === 1,
  }));
  const daily = (j.daily.time as string[]).map((d, k) => ({
    date: d,
    max: j.daily.temperature_2m_max[k],
    min: j.daily.temperature_2m_min[k],
    code: j.daily.weather_code[k],
  }));
  return {
    fetchedAt: Date.now(),
    key: cacheKey(city, unit),
    current: {
      temp: cur.temperature_2m,
      feels: cur.apparent_temperature,
      humidity: cur.relative_humidity_2m,
      wind: cur.wind_speed_10m,
      code: cur.weather_code,
      isDay: cur.is_day === 1,
      time: cur.time,
    },
    today: { max: daily[0]?.max ?? cur.temperature_2m, min: daily[0]?.min ?? cur.temperature_2m },
    hourly,
    daily,
  };
}

function cacheKey(city: City, unit: string) {
  return `${city.lat.toFixed(3)},${city.lon.toFixed(3)},${unit}`;
}

function readCache(): Weather | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Weather for the chosen city, cached for 30 minutes and refreshed in the background. */
export function useWeather(city: City | null, unit: "c" | "f") {
  const [data, setData] = useState<Weather | null>(() => {
    const c = readCache();
    return city && c && c.key === cacheKey(city, unit) ? c : null;
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!city) {
      setData(null);
      return;
    }
    let dead = false;
    const load = async (force: boolean) => {
      const cached = readCache();
      if (!force && cached && cached.key === cacheKey(city, unit) && Date.now() - cached.fetchedAt < MAX_AGE) {
        setData(cached);
        return;
      }
      setLoading(true);
      try {
        const w = await fetchWeather(city, unit);
        if (dead) return;
        localStorage.setItem(CACHE_KEY, JSON.stringify(w));
        setData(w);
        setError(null);
      } catch (e) {
        if (!dead) setError(e instanceof Error ? e.message : "Weather unavailable");
      } finally {
        if (!dead) setLoading(false);
      }
    };
    void load(nonce > 0);
    const id = window.setInterval(() => void load(false), 5 * 60 * 1000);
    return () => {
      dead = true;
      clearInterval(id);
    };
  }, [city?.lat, city?.lon, unit, nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error, loading, refresh: () => setNonce((n) => n + 1) };
}

export function weatherInfo(code: number, isDay = true): { label: string; Icon: LucideIcon; color: string } {
  if (code === 0) return isDay ? { label: "Clear", Icon: Sun, color: "#fbbf24" } : { label: "Clear", Icon: Moon, color: "#c4b5fd" };
  if (code <= 2) return isDay ? { label: "Partly cloudy", Icon: CloudSun, color: "#fcd34d" } : { label: "Partly cloudy", Icon: CloudMoon, color: "#c4b5fd" };
  if (code === 3) return { label: "Cloudy", Icon: Cloud, color: "#cbd5e1" };
  if (code === 45 || code === 48) return { label: "Fog", Icon: CloudFog, color: "#cbd5e1" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", Icon: CloudDrizzle, color: "#7dd3fc" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: "Rain", Icon: CloudRain, color: "#60a5fa" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Snow", Icon: CloudSnow, color: "#e0f2fe" };
  if (code >= 95) return { label: "Thunderstorm", Icon: CloudLightning, color: "#a78bfa" };
  return { label: "—", Icon: Cloud, color: "#cbd5e1" };
}
