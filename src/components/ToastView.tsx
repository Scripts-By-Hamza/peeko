import { toneColor, type ToastData } from "../lib/toast";
import { Ring } from "./ui";

/**
 * A "notice": it takes over the notch for a few seconds (plug in, timer done, low battery).
 * Leading icon in a tinted disc, title + sub-line, and a level ring when there is a value.
 */
export default function ToastView({ t, compact = false, width, height }: { t: ToastData; compact?: boolean; width?: number; height?: number }) {
  const color = toneColor[t.tone ?? "blue"];
  const disc = compact ? 28 : 38;
  return (
    <div
      className={`${width ? "view" : ""} view-in flex h-full items-center gap-3 ${compact ? "px-3" : "pr-5 pl-4"} text-white`}
      style={width ? { width, height } : undefined}
    >
      <div
        className={`grid shrink-0 place-items-center rounded-full ${t.live ? "pulse-soft" : ""}`}
        style={{ width: disc, height: disc, background: `color-mix(in srgb, ${color} 20%, transparent)`, color }}
      >
        {t.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] leading-tight font-semibold">{t.title}</div>
        {t.sub && <div className="mt-0.5 truncate text-[12px] leading-tight text-white/55">{t.sub}</div>}
      </div>
      {t.progress != null && (
        <div className="relative grid shrink-0 place-items-center">
          <Ring value={t.progress * 100} color={color} size={compact ? 26 : 34} stroke={3} />
          <span className="num absolute text-[10px] font-semibold" style={{ color }}>
            {Math.round(t.progress * 100)}
          </span>
        </div>
      )}
    </div>
  );
}
