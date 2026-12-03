import { useEffect, useRef, useState } from "react";
import { BatteryCharging, BatteryFull, BatteryLow, PlugZap, Unplug } from "lucide-react";
import type { BatteryInfo } from "../lib/types";
import type { Settings } from "../lib/settings";
import type { ShowToast } from "../lib/toast";
import { notify } from "../lib/alerts";
import { fmtDuration } from "../lib/format";

export interface ChargeSession {
  start: number;
  startPercent: number;
  samples: { t: number; p: number }[];
}

const SAMPLE_EVERY = 10_000; // ms
const MAX_SAMPLES = 1500; // ~4 h at 10 s

/**
 * Watches the battery: shows plug / unplug pop-ups, low and full alerts,
 * and records the current charging session (for the live chart).
 */
export function useBatteryWatch(b: BatteryInfo | null, settings: Settings, show: ShowToast) {
  const prev = useRef<BatteryInfo | null>(null);
  const alerted = useRef({ low: false, full: false });
  const [session, setSession] = useState<ChargeSession | null>(null);

  useEffect(() => {
    if (!b) return;
    const p = prev.current;
    prev.current = b;
    const pct = Math.round(b.percent);
    const now = Date.now();

    // --- charging session ---
    if (b.plugged) {
      setSession((cur) => {
        if (!cur || (p && !p.plugged)) return { start: now, startPercent: b.percent, samples: [{ t: now, p: b.percent }] };
        const last = cur.samples[cur.samples.length - 1];
        if (now - last.t < SAMPLE_EVERY) return cur;
        return { ...cur, samples: [...cur.samples, { t: now, p: b.percent }].slice(-MAX_SAMPLES) };
      });
    } else if (!p || p.plugged) {
      setSession(null);
    }

    // First reading after start: remember state, don't alert.
    if (!p) {
      alerted.current.full = b.plugged && b.percent >= settings.fullBattery;
      alerted.current.low = !b.plugged && b.percent <= settings.lowBattery;
      return;
    }

    // --- plug / unplug ---
    if (p.plugged !== b.plugged) {
      if (b.plugged) {
        show({
          icon: <PlugZap size={18} />,
          title: b.charging || b.percent < 99 ? "Charging" : "Plugged in",
          sub: `${pct}%${b.secsToFull ? ` · full in ${fmtDuration(b.secsToFull)}` : ""}`,
          tone: "green",
          progress: b.percent / 100,
          live: true,
        });
      } else {
        show({
          icon: <Unplug size={18} />,
          title: "On battery",
          sub: `${pct}%${b.secsToEmpty ? ` · ${fmtDuration(b.secsToEmpty)} left` : ""}`,
          tone: "amber",
          progress: b.percent / 100,
        });
      }
    }

    // --- low battery ---
    if (!b.plugged && b.percent <= settings.lowBattery && !alerted.current.low) {
      alerted.current.low = true;
      show({ icon: <BatteryLow size={18} />, title: "Battery low", sub: `${pct}% left · plug in soon`, tone: "red", progress: b.percent / 100, duration: 6000 });
      notify("Battery low", `${pct}% left. Plug in your charger.`);
    }
    if (b.plugged || b.percent > settings.lowBattery + 2) alerted.current.low = false;

    // --- full / target reached ---
    if (b.plugged && b.percent >= settings.fullBattery && !alerted.current.full) {
      alerted.current.full = true;
      const title = settings.fullBattery >= 100 ? "Fully charged" : `Reached ${settings.fullBattery}%`;
      show({ icon: <BatteryFull size={18} />, title, sub: "You can unplug the charger", tone: "green", progress: b.percent / 100, duration: 6000 });
      notify(title, "You can unplug the charger.");
    }
    if (!b.plugged || b.percent < settings.fullBattery - 3) alerted.current.full = false;
  }, [b]); // eslint-disable-line react-hooks/exhaustive-deps

  return session;
}

/**
 * Time to full in seconds: from the driver when available, otherwise estimated from
 * how fast the % rose over the last 10 minutes of this session.
 */
export function timeToFull(b: BatteryInfo | null, s: ChargeSession | null): number | null {
  if (!b || !b.plugged || b.full) return null;
  if (b.secsToFull && b.secsToFull > 0) return b.secsToFull;
  if (!s || s.samples.length < 3) return null;
  const last = s.samples[s.samples.length - 1];
  const from = s.samples.find((x) => last.t - x.t <= 10 * 60_000) ?? s.samples[0];
  const dt = (last.t - from.t) / 1000;
  const dp = last.p - from.p;
  if (dt < 60 || dp <= 0) return null;
  return ((100 - b.percent) / dp) * dt;
}

export function batteryLabel(b: BatteryInfo): string {
  if (b.plugged && b.full) return "Fully charged";
  if (b.charging) return "Charging";
  if (b.plugged) return "Plugged in, not charging";
  return "On battery";
}

export { BatteryCharging };
