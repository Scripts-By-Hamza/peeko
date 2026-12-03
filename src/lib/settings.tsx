import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useStored } from "./storage";

export interface City {
  name: string;
  lat: number;
  lon: number;
  country?: string;
  admin?: string;
}

export interface ClockWidget {
  id: string;
  zone: string;
  style: "digital" | "analog";
}

export const MAX_WIDGETS = 5;

export interface Settings {
  theme: "dark" | "light";
  /** opacity of the closed notch, 0.4..1 */
  opacity: number;
  /** old on/off switch, kept so older saved settings still load */
  hoverOpen: boolean;
  /** how the closed notch opens */
  openOn: "hover" | "click";
  statsBar: boolean;
  showNet: boolean;
  showDisk: boolean;
  lowBattery: number;
  fullBattery: number;
  tempUnit: "c" | "f";
  city: City | null;
  worldClocks: string[];
  shortcuts: { toggle: string; clipboard: string; calculator: string; hide: string };
  /** shrink the notch to a thin line when a window covers the top of the screen; always hide in full screen */
  smartHide: "off" | "maximized" | "fullscreen";
  /** apps (exe names) where the notch always shrinks to a line */
  hideApps: string[];
  /** hold Ctrl to click through the closed notch */
  ctrlClickThrough: boolean;
  /** desktop clock widgets, max 5 */
  widgets: ClockWidget[];
  features: { clipboard: boolean; timers: boolean; converter: boolean; weather: boolean; calculator: boolean };
}

export const DEFAULTS: Settings = {
  theme: "dark",
  opacity: 1,
  hoverOpen: true,
  openOn: "hover",
  statsBar: false,
  showNet: true,
  showDisk: true,
  lowBattery: 20,
  fullBattery: 100,
  tempUnit: "c",
  city: null,
  worldClocks: ["Asia/Karachi", "Asia/Dubai", "Europe/London", "America/New_York"],
  shortcuts: { toggle: "Ctrl+Alt+N", clipboard: "Ctrl+Alt+V", calculator: "Ctrl+Alt+C", hide: "Ctrl+Alt+H" },
  smartHide: "maximized",
  hideApps: [],
  ctrlClickThrough: true,
  widgets: [],
  features: { clipboard: true, timers: true, converter: true, weather: true, calculator: true },
};

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useStored<Partial<Settings>>("nb.settings", DEFAULTS);

  // Merge with defaults so new settings added in updates get a value.
  const settings = useMemo<Settings>(
    () => ({
      ...DEFAULTS,
      ...stored,
      // older versions only had "open on hover: off", which now means "open on click"
      openOn: stored.openOn ?? (stored.hoverOpen === false ? "click" : "hover"),
      shortcuts: { ...DEFAULTS.shortcuts, ...stored.shortcuts },
      features: { ...DEFAULTS.features, ...stored.features },
    }),
    [stored],
  );

  const update = useCallback(
    (patch: Partial<Settings>) => setStored((cur) => ({ ...cur, ...patch })),
    [setStored],
  );

  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings outside SettingsProvider");
  return ctx;
}
