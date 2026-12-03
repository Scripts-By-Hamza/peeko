import type { ReactNode } from "react";

/** Small battery glyph with fill level and charging bolt. */
export function BatteryIcon({ percent, charging, plugged, low, size = 22 }: { percent: number; charging?: boolean; plugged?: boolean; low?: boolean; size?: number }) {
  const w = size;
  const h = size * 0.5;
  const fill = Math.max(0.06, Math.min(1, percent / 100));
  const color = charging || (plugged && percent >= 99) ? "var(--green)" : low ? "var(--red)" : "currentColor";
  return (
    <svg width={w + 3} height={h} viewBox={`0 0 ${w + 3} ${h}`} aria-hidden>
      <rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={h * 0.28} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.2} />
      <rect x={w + 0.4} y={h * 0.32} width={1.8} height={h * 0.36} rx={0.8} fill="currentColor" fillOpacity={0.45} />
      <rect x={2.4} y={2.4} width={(w - 4.8) * fill} height={h - 4.8} rx={h * 0.16} fill={color} />
      {(charging || plugged) && (
        <path
          d={`M${w * 0.55} ${h * 0.12} L${w * 0.36} ${h * 0.56} H${w * 0.5} L${w * 0.44} ${h * 0.9} L${w * 0.66} ${h * 0.42} H${w * 0.52} Z`}
          fill="#fff"
          stroke="#000"
          strokeOpacity={0.35}
          strokeWidth={0.6}
        />
      )}
    </svg>
  );
}

/** Tiny SVG line chart. Values are drawn between `min` and `max`. */
export function Sparkline({ values, min = 0, max = 100, color = "var(--blue)", height = 36, fill = true, className = "" }: { values: number[]; min?: number; max?: number; color?: string; height?: number; fill?: boolean; className?: string }) {
  const W = 100;
  if (values.length < 2) return <div className={className} style={{ height }} />;
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, height - ((Math.min(max, Math.max(min, v)) - min) / span) * (height - 2) - 1]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
  const id = `g${Math.abs(color.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1e6}`;
  return (
    <svg className={className} width="100%" height={height} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.35} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {fill && <path d={`${line} L${W},${height} L0,${height} Z`} fill={`url(#${id})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** A layer of the panel: quiet white lift plus a 1px inner ring. Radius 16 sits inside the 28 px notch with 12 px padding. */
export function Card({ children, className = "", title, right }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <div className={`surface rounded-2xl p-3 ${className}`}>
      {(title || right) && (
        <div className="caps mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5">{title}</span>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

/** Small ring gauge for the closed notch and stat cards. */
export function Ring({ value, color, size = 15, stroke = 2.4, track = "rgba(255,255,255,.16)" }: { value: number; color: string; size?: number; stroke?: number; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value)) / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - v)}
        style={{ transition: "stroke-dashoffset .7s cubic-bezier(.23,1,.32,1), stroke .3s" }}
      />
    </svg>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-[11px]" style={{ color: "var(--muted)" }}>{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200"
        style={{ background: checked ? "var(--green)" : "var(--card-2)" }}
      >
        <span
          className="absolute top-[3px] left-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.35)] transition-transform duration-200"
          style={{ transform: `translateX(${checked ? 16 : 0}px)`, transitionTimingFunction: "var(--ease-out)" }}
        />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-[11px] p-[3px]" style={{ background: "var(--well)", boxShadow: "inset 0 0 0 1px var(--ring)" }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className="rounded-lg px-3 py-1 text-xs font-medium transition-colors"
          style={{ background: v === value ? "var(--card-2)" : "transparent", color: v === value ? "var(--text)" : "var(--muted)" }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function IconButton({ children, onClick, title, active, className = "" }: { children: ReactNode; onClick?: () => void; title?: string; active?: boolean; className?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className={`grid h-8 w-8 place-items-center rounded-[10px] transition-[background-color,color,transform] duration-150 hover:bg-[var(--card-2)] hover:text-[var(--text)] active:scale-[0.94] ${className}`}
      style={{ color: active ? "var(--text)" : "var(--muted)", background: active ? "var(--card-2)" : undefined }}
    >
      {children}
    </button>
  );
}

export function Meter({ value, color = "var(--blue)", sheen = false, height = 6 }: { value: number; color?: string; sheen?: boolean; height?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full" style={{ background: "var(--card-2)", height }}>
      <div
        className={`h-full rounded-full transition-[width] duration-700 ${sheen ? "charging-sheen" : ""}`}
        style={{ width: `${Math.max(2, Math.min(100, value))}%`, backgroundColor: color, transitionTimingFunction: "var(--ease-out)" }}
      />
    </div>
  );
}
