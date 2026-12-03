export function fmtBytes(b: number, digits = 1): string {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i < 2 ? 0 : digits)} ${u[i]}`;
}

export function fmtSpeed(bps: number): string {
  return `${fmtBytes(bps)}/s`;
}

/** 4380 -> "1 h 13 m" */
export function fmtDuration(secs: number): string {
  if (!isFinite(secs) || secs < 0) return "";
  const m = Math.round(secs / 60);
  if (m < 1) return "< 1 m";
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, "0")} m` : `${m} m`;
}

/** milliseconds -> "04:32" or "1:04:32" */
export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** stopwatch: "01:02.34" */
export function fmtStopwatch(ms: number): string {
  const cs = Math.floor((ms % 1000) / 10);
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000) % 60;
  const h = Math.floor(ms / 3600000);
  const base = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  return h ? `${h}:${base}` : base;
}

export function timeAgo(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

export function fmtTime(d: Date | number, tz?: string): string {
  return new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: tz });
}

export function fmtNumber(n: number, maxFrac = 2): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: maxFrac });
}
