import { useEffect, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
import { Clock3, ExternalLink, EyeOff, Info, Keyboard, Minus, MousePointerClick, Palette, Plus, RotateCcw, Settings2, ShieldCheck, Trash2, X } from "lucide-react";
import { call, isTauri } from "../lib/bridge";
import { APP } from "../lib/app";
import { DEFAULTS, MAX_WIDGETS, useSettings, type ClockWidget, type Settings } from "../lib/settings";
import { eventToAccelerator } from "../hooks/useShortcuts";
import { IconButton, Segmented, Toggle } from "./ui";
import { WIDGET_SIZE, WidgetFace } from "./ClockWidget";
import { ZONES } from "../tabs/Timers";
import peekoDark from "../assets/peeko-dark.png";
import peekoLight from "../assets/peeko-light.png";

type Section = "settings" | "appearance" | "widgets" | "about";

const NAV: { id: Section; label: string; icon: ReactNode }[] = [
  { id: "settings", label: "Settings", icon: <Settings2 size={16} /> },
  { id: "appearance", label: "Appearance", icon: <Palette size={16} /> },
  { id: "widgets", label: "Widgets", icon: <Clock3 size={16} /> },
  { id: "about", label: "About", icon: <Info size={16} /> },
];

/** The app's own settings window: sidebar with the app name on the left, content on the right. */
export default function SettingsWindow() {
  const { settings } = useSettings();
  const [section, setSection] = useState<Section>("settings");
  const win = isTauri ? getCurrentWindow() : null;

  // Esc closes (hides) the window, like a dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(document.activeElement as HTMLElement | null)?.dataset.recording) void win?.hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [win]);

  const light = settings.theme === "light";
  return (
    <div className={`settings-root flex h-full w-full ${light ? "light" : ""}`}>
      {/* ---------- sidebar (left) ---------- */}
      <aside className="flex w-[232px] shrink-0 flex-col border-r" style={{ background: "var(--side)", borderColor: "var(--line)" }}>
        <div data-tauri-drag-region className="flex items-center gap-3 px-5 pt-6 pb-6">
          <PeekoMark size={44} />
          <div className="min-w-0">
            <div className="text-[17px] leading-tight font-bold tracking-[0.02em]">{APP.name}</div>
            <div className="text-[11.5px]" style={{ color: "var(--muted)" }}>Version {APP.version}</div>
          </div>
        </div>

        <nav className="flex flex-col gap-0.5 px-3" aria-label="Settings sections">
          {NAV.map((n) => {
            const active = n.id === section;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setSection(n.id)}
                aria-current={active ? "page" : undefined}
                className="relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-left text-[13.5px] transition-colors duration-150 hover:bg-[var(--card)]"
                style={{ background: active ? "var(--card-2)" : undefined, color: active ? "var(--text)" : "var(--muted)", fontWeight: active ? 600 : 500 }}
              >
                {active && <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-full" style={{ background: "var(--blue)" }} />}
                {n.icon}
                {n.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto px-5 pb-5 text-[11.5px] leading-relaxed" style={{ color: "var(--muted)" }}>
          <div>Developed and built by</div>
          <button
            type="button"
            onClick={() => void call("open_github")}
            title="Open GitHub"
            className="mt-0.5 flex items-center gap-1.5 font-semibold transition-colors hover:text-[var(--blue)]"
            style={{ color: "var(--text)" }}
          >
            <GithubMark size={13} /> {APP.author}
          </button>
        </div>
      </aside>

      {/* ---------- content ---------- */}
      <main className="flex min-w-0 flex-1 flex-col">
        <div data-tauri-drag-region className="flex h-14 shrink-0 items-center justify-between pr-2 pl-7">
          <h1 data-tauri-drag-region className="text-[19px] font-semibold tracking-[-0.01em]">
            {NAV.find((n) => n.id === section)!.label}
          </h1>
          <div className="flex items-center gap-1">
            <WinButton title="Minimise" onClick={() => void win?.minimize()}>
              <Minus size={15} />
            </WinButton>
            <WinButton title="Close" danger onClick={() => void win?.hide()}>
              <X size={15} />
            </WinButton>
          </div>
        </div>
        <div key={section} className="no-scrollbar fade-in min-h-0 flex-1 px-7 pb-7">
          {section === "settings" && <GeneralSection />}
          {section === "appearance" && <AppearanceSection />}
          {section === "widgets" && <WidgetsSection />}
          {section === "about" && <AboutSection light={light} />}
        </div>
      </main>
    </div>
  );
}

/* ================= sections ================= */

function GeneralSection() {
  const { settings: s, update } = useSettings();
  const [autostart, setAutostart] = useState(false);

  useEffect(() => {
    if (isTauri) void autostartEnabled().then(setAutostart).catch(() => {});
  }, []);

  const setAuto = async (v: boolean) => {
    setAutostart(v);
    try {
      if (v) await enableAutostart();
      else await disableAutostart();
    } catch {
      setAutostart(!v);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Group title="Opening the notch" icon={<MousePointerClick size={13} />}>
        <Row label="Open the notch when I" hint={s.openOn === "hover" ? "Rest the mouse on it. It closes when the mouse leaves." : "Click it. It stays open until you click somewhere else."}>
          <Segmented value={s.openOn} options={[["hover", "Hover"], ["click", "Click"]]} onChange={(v) => update({ openOn: v, hoverOpen: v === "hover" })} />
        </Row>
        <Line />
        <ToggleRow label="Start with Windows" hint={`${APP.name} opens by itself when you sign in`} checked={autostart} onChange={setAuto} />
      </Group>

      <HidingGroup />

      <Group title="Keyboard shortcuts" icon={<Keyboard size={13} />}>
        <ShortcutRow label="Open / close the notch" value={s.shortcuts.toggle} onChange={(v) => update({ shortcuts: { ...s.shortcuts, toggle: v } })} />
        <Line />
        <ShortcutRow label="Clipboard history" value={s.shortcuts.clipboard} onChange={(v) => update({ shortcuts: { ...s.shortcuts, clipboard: v } })} />
        <Line />
        <ShortcutRow label="Calculator" value={s.shortcuts.calculator} onChange={(v) => update({ shortcuts: { ...s.shortcuts, calculator: v } })} />
        <Line />
        <ShortcutRow label="Hide / show the notch" value={s.shortcuts.hide} onChange={(v) => update({ shortcuts: { ...s.shortcuts, hide: v } })} />
        <Line />
        <div className="flex justify-end px-4 py-2.5">
          <button type="button" className="btn text-[12px]" onClick={() => update({ shortcuts: DEFAULTS.shortcuts })}>
            Reset to defaults
          </button>
        </div>
      </Group>

      <Group title="Battery alerts">
        <SliderRow label="Warn me when battery is low at" value={s.lowBattery} min={5} max={50} step={5} onChange={(v) => update({ lowBattery: v })} />
        <Line />
        <SliderRow label="Tell me it's charged at" hint="Choose 80% if you want to protect the battery" value={s.fullBattery} min={50} max={100} step={5} onChange={(v) => update({ fullBattery: v })} />
      </Group>

      <Group title="System stats">
        <ToggleRow label="Floating stats bar" hint="A small CPU / RAM bar you can drag near the taskbar" checked={s.statsBar} onChange={(v) => update({ statsBar: v })} />
        <Line />
        <ToggleRow label="Show network speed" checked={s.showNet} onChange={(v) => update({ showNet: v })} />
        <Line />
        <ToggleRow label="Show disk space" checked={s.showDisk} onChange={(v) => update({ showDisk: v })} />
      </Group>

      <Group title="Privacy" icon={<ShieldCheck size={13} />}>
        <Row label="Clipboard history" hint="Copies from password managers are never saved">
          <button type="button" className="btn text-[12px]" style={{ color: "var(--red)" }} onClick={() => void call("clip_clear")}>
            Clear history
          </button>
        </Row>
      </Group>
    </div>
  );
}

function AppearanceSection() {
  const { settings: s, update } = useSettings();
  const feature = (k: keyof Settings["features"], v: boolean) => update({ features: { ...s.features, [k]: v } });

  return (
    <div className="flex flex-col gap-6">
      <Group title="Theme">
        <div className="grid grid-cols-2 gap-3 p-3">
          <ThemeCard label="Dark" active={s.theme === "dark"} onClick={() => update({ theme: "dark" })} dark />
          <ThemeCard label="Light" active={s.theme === "light"} onClick={() => update({ theme: "light" })} />
        </div>
      </Group>

      <Group title="Closed notch">
        <Row label="Opacity" hint="How solid the closed notch looks">
          <div className="flex w-[200px] items-center gap-3">
            <input type="range" min={0.4} max={1} step={0.05} value={s.opacity} onChange={(e) => update({ opacity: Number(e.target.value) })} className="w-full accent-[var(--blue)]" aria-label="Opacity" />
            <span className="w-10 text-right tabular font-medium">{Math.round(s.opacity * 100)}%</span>
          </div>
        </Row>
        <Line />
        <div className="flex justify-center px-4 py-5">
          <div className="flex h-9 w-[300px] items-center justify-between rounded-b-[14px] px-4 text-[12px] font-semibold text-white" style={{ background: `rgba(0,0,0,${s.opacity})` }}>
            <span style={{ color: "var(--green)" }}>82%</span>
            <span className="text-white/85">10:58 AM</span>
            <span>26 · 64</span>
          </div>
        </div>
      </Group>

      <Group title="Panel tabs" hint="Hide the tools you don't use">
        <ToggleRow label="Clipboard history" checked={s.features.clipboard} onChange={(v) => feature("clipboard", v)} />
        <Line />
        <ToggleRow label="Timers & world clocks" checked={s.features.timers} onChange={(v) => feature("timers", v)} />
        <Line />
        <ToggleRow label="Currency converter" checked={s.features.converter} onChange={(v) => feature("converter", v)} />
        <Line />
        <ToggleRow label="Weather" checked={s.features.weather} onChange={(v) => feature("weather", v)} />
        <Line />
        <ToggleRow label="Calculator" checked={s.features.calculator} onChange={(v) => feature("calculator", v)} />
      </Group>
    </div>
  );
}

const SMART_HINT: Record<Settings["smartHide"], string> = {
  off: "The notch always stays on top of everything.",
  maximized: "Shrinks to a thin line when a window covers the top of the screen, so tabs stay clickable. Hover the line to bring it back. Hides fully in full screen.",
  fullscreen: "Hides only while a video, game or app fills the whole screen.",
};

/** Smart hide, the per-app list and Ctrl click-through. */
function HidingGroup() {
  const { settings: s, update } = useSettings();
  const [apps, setApps] = useState<{ exe: string; title: string }[]>([]);
  const refresh = () => void call<{ exe: string; title: string }[]>("list_window_apps").then((a) => setApps(a ?? [])).catch(() => {});
  useEffect(refresh, []);

  const choices = apps.filter((a) => !s.hideApps.includes(a.exe));
  const add = (exe: string) => exe && update({ hideApps: [...s.hideApps, exe] });
  const remove = (exe: string) => update({ hideApps: s.hideApps.filter((x) => x !== exe) });

  return (
    <Group title="Hiding" icon={<EyeOff size={13} />}>
      <Row label="Smart hide" hint={SMART_HINT[s.smartHide]}>
        <Segmented value={s.smartHide} options={[["off", "Off"], ["maximized", "Maximized"], ["fullscreen", "Full screen"]]} onChange={(v) => update({ smartHide: v })} />
      </Row>
      {s.smartHide === "maximized" && <LinePreview />}
      <Line />
      <div className="px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium">Always hide in these apps</div>
            <div className="mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>The notch shrinks to a line while one of these is in front, even if it isn't maximized.</div>
          </div>
          <select
            aria-label="Add an app"
            className="field w-[190px] shrink-0 py-1.5 text-[12.5px]"
            value=""
            onMouseDown={refresh}
            onFocus={refresh}
            onChange={(e) => add(e.target.value)}
          >
            <option value="">Add an open app…</option>
            {choices.map((a) => (
              <option key={a.exe} value={a.exe}>
                {appName(a.exe)}
              </option>
            ))}
          </select>
        </div>
        {s.hideApps.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {s.hideApps.map((exe) => (
              <span key={exe} className="inline-flex h-7 items-center gap-1 rounded-full pr-1 pl-3 text-[12px] font-medium" style={{ background: "var(--card-2)", boxShadow: "inset 0 0 0 1px var(--ring)" }}>
                {appName(exe)}
                <button type="button" title={`Remove ${appName(exe)}`} aria-label={`Remove ${appName(exe)}`} onClick={() => remove(exe)} className="grid h-5 w-5 place-items-center rounded-full transition-colors hover:bg-[var(--card-2)]" style={{ color: "var(--muted)" }}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
      <Line />
      <ToggleRow label="Hold Ctrl to click through" hint="While Ctrl is held, clicks go through the closed notch to the tab or button under it" checked={s.ctrlClickThrough} onChange={(v) => update({ ctrlClickThrough: v })} />
    </Group>
  );
}

/** "chrome.exe" -> "Chrome" */
function appName(exe: string) {
  const base = exe.replace(/\.exe$/i, "");
  const known: Record<string, string> = { msedge: "Microsoft Edge", code: "VS Code", chrome: "Chrome", firefox: "Firefox", brave: "Brave", opera: "Opera", winword: "Word", excel: "Excel", powerpnt: "PowerPoint", windowsterminal: "Terminal" };
  return known[base.toLowerCase()] ?? base.charAt(0).toUpperCase() + base.slice(1);
}

/** A small picture of what smart hide does: browser tabs at the top of the screen, the notch as a thin line. */
function LinePreview() {
  return (
    <div className="px-4 pb-3">
      <div className="relative h-[46px] overflow-hidden rounded-xl" style={{ background: "var(--well)", boxShadow: "inset 0 0 0 1px var(--ring)" }} aria-hidden>
        <div className="absolute inset-x-0 top-0 flex h-[30px] items-end gap-1 px-2" style={{ background: "var(--card)" }}>
          {["Inbox", "Docs", "Store", "Notes", "Music"].map((t, i) => (
            <div key={t} className="flex h-[22px] w-[86px] items-center rounded-t-lg px-2 text-[10.5px] font-medium" style={{ background: i === 2 ? "var(--card-2)" : "transparent", color: i === 2 ? "var(--text)" : "var(--faint)" }}>
              {t}
            </div>
          ))}
        </div>
        <div className="absolute top-0 left-1/2 h-[4px] w-[66px] -translate-x-1/2 rounded-b-[3px] bg-black" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,.12)" }} />
        <div className="absolute inset-x-2 bottom-[7px] h-[8px] rounded-full" style={{ background: "var(--card)" }} />
      </div>
    </div>
  );
}

/* ---------------- widgets ---------------- */

const newId = () => Math.random().toString(36).slice(2, 10);

function WidgetsSection() {
  const { settings: s, update } = useSettings();
  const list = s.widgets;
  const full = list.length >= MAX_WIDGETS;
  const set = (id: string, patch: Partial<ClockWidget>) => update({ widgets: list.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
  const add = () => {
    if (full) return;
    const used = new Set(list.map((w) => w.zone));
    const zone = ["local", ...s.worldClocks, ...ZONES.map((z) => z[0])].find((z) => !used.has(z)) ?? "local";
    update({ widgets: [...list, { id: newId(), zone, style: "digital" }] });
  };
  const remove = (id: string) => {
    localStorage.removeItem(`nb.widget.${id}`);
    update({ widgets: list.filter((w) => w.id !== id) });
  };
  // new ids make fresh windows, which open in the default column on the right
  const resetSpots = () => {
    list.forEach((w) => localStorage.removeItem(`nb.widget.${w.id}`));
    update({ widgets: list.map((w) => ({ ...w, id: newId() })) });
  };

  return (
    <div className="flex flex-col gap-6">
      {list.length === 0 ? (
        <div className="surface flex items-center gap-6 rounded-2xl p-6">
          <div className="shrink-0" aria-hidden>
            <MiniFace w={{ id: "x", zone: "local", style: "digital" }} k={0.62} />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold">Clocks on your desktop</div>
            <p className="mt-1 text-[12.5px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Add up to {MAX_WIDGETS} clocks for the cities you work with. They sit on the desktop behind your windows, and you can drag them anywhere.
            </p>
            <button type="button" className="btn mt-3 text-[12.5px] font-medium" onClick={add}>
              <Plus size={14} /> Add a clock
            </button>
          </div>
        </div>
      ) : (
        <Group title="Clock widgets" icon={<Clock3 size={13} />} hint={`${list.length} of ${MAX_WIDGETS}`}>
          {list.map((w, i) => (
            <div key={w.id}>
              {i > 0 && <Line />}
              <div className="flex items-center gap-4 px-4 py-3">
                <div className="grid h-[60px] w-[132px] shrink-0 place-items-center" aria-hidden>
                  <MiniFace w={w} />
                </div>
                <select aria-label="City" value={w.zone} onChange={(e) => set(w.id, { zone: e.target.value })} className="field min-w-0 flex-1 py-1.5 text-[13px]">
                  <option value="local">Local time (this PC)</option>
                  {ZONES.map(([z, n]) => (
                    <option key={z} value={z}>
                      {n}
                    </option>
                  ))}
                </select>
                <Segmented value={w.style} options={[["digital", "Digital"], ["analog", "Analog"]]} onChange={(v) => set(w.id, { style: v })} />
                <IconButton title="Remove clock" onClick={() => remove(w.id)}>
                  <Trash2 size={15} />
                </IconButton>
              </div>
            </div>
          ))}
          <Line />
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="text-[12px]" style={{ color: "var(--muted)" }}>
              {full ? `That's the most: ${MAX_WIDGETS} clocks.` : "Drag a clock on the desktop to move it. PEEKO remembers the spot."}
            </span>
            <div className="flex shrink-0 gap-2">
              <button type="button" className="btn text-[12px]" onClick={resetSpots} title="Move all clocks back to the right edge">
                <RotateCcw size={13} /> Reset spots
              </button>
              <button type="button" className="btn text-[12px] font-medium disabled:pointer-events-none disabled:opacity-40" onClick={add} disabled={full}>
                <Plus size={14} /> Add clock
              </button>
            </div>
          </div>
        </Group>
      )}
    </div>
  );
}

/** The card shrunk into its preview well (scale keeps the layout size, so wrap it in a box of the scaled size). */
function MiniFace({ w, k = 0.32 }: { w: ClockWidget; k?: number }) {
  const [fw, fh] = WIDGET_SIZE[w.style];
  return (
    <div className="relative" style={{ width: fw * k, height: fh * k }}>
      <div className="clock-widget absolute top-0 left-0 origin-top-left p-1" style={{ width: fw, height: fh, transform: `scale(${k})`, cursor: "default" }}>
        <WidgetFace w={w} />
      </div>
    </div>
  );
}

function AboutSection({ light }: { light: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="surface flex flex-col items-center rounded-2xl px-6 pt-7 pb-6 text-center">
        <img src={light ? peekoLight : peekoDark} alt={APP.name} draggable={false} className="mb-4 h-[104px] w-auto object-contain" />
        <div className="text-[13px]" style={{ color: "var(--muted)" }}>{APP.tagline}</div>
        <div className="mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular" style={{ background: "var(--card-2)" }}>
          Version {APP.version}
        </div>
      </div>

      <Group title="Made by">
        <Row label={APP.author} hint="Design and development">
          <button type="button" className="btn text-[12.5px] font-medium" onClick={() => void call("open_github")}>
            <GithubMark /> GitHub <ExternalLink size={12} style={{ opacity: 0.6 }} />
          </button>
        </Row>
      </Group>

      <Group title="Privacy">
        <p className="px-4 py-3.5 text-[12.5px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Everything stays on this PC. No account, no tracking. The internet is only used for weather and currency rates.
        </p>
      </Group>

      <Group title="Thanks to">
        <Row label="Weather" hint="Open-Meteo, free weather data"><span /></Row>
        <Line />
        <Row label="Currency rates" hint="ExchangeRate-API"><span /></Row>
        <Line />
        <Row label="Icons" hint="Lucide"><span /></Row>
      </Group>

      <div className="text-center text-[11.5px]" style={{ color: "var(--faint)" }}>
        © {new Date().getFullYear()} {APP.author}.
      </div>
    </div>
  );
}

/* ================= building blocks ================= */

/** Windows-11-style settings group: a caption above one rounded surface of rows. */
function Group({ title, hint, icon, children }: { title: string; hint?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="caps flex items-center gap-1.5">{icon}{title}</h2>
        {hint && <span className="text-[11.5px]" style={{ color: "var(--faint)" }}>{hint}</span>}
      </div>
      <div className="surface rounded-2xl">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-2.5">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="px-4 py-1.5">
      <Toggle label={<span className="text-[13.5px] font-medium">{label}</span>} hint={hint ? <span className="text-[12px]">{hint}</span> : undefined} checked={checked} onChange={onChange} />
    </div>
  );
}

function Line() {
  return <div className="mx-4 h-px" style={{ background: "var(--line)" }} />;
}

function SliderRow({ label, hint, value, min, max, step, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Row label={label} hint={hint}>
      <div className="flex w-[200px] items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--blue)]" aria-label={label} />
        <span className="w-10 text-right tabular font-medium">{value}%</span>
      </div>
    </Row>
  );
}

function ShortcutRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [recording, setRecording] = useState(false);
  return (
    <Row label={label} hint={recording ? "Press the new keys, or Esc to cancel" : undefined}>
      <button
        type="button"
        data-recording={recording ? "1" : undefined}
        onClick={() => setRecording(true)}
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          if (!recording) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return setRecording(false);
          const acc = eventToAccelerator(e);
          if (acc) {
            onChange(acc);
            setRecording(false);
          }
        }}
        className="min-w-[132px] rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold tabular transition-colors"
        style={{
          background: recording ? "color-mix(in srgb, var(--blue) 22%, transparent)" : "var(--well)",
          boxShadow: `inset 0 0 0 1px ${recording ? "var(--blue)" : "var(--ring)"}`,
          color: recording ? "var(--blue)" : "var(--text)",
        }}
        title="Click, then press the new keys"
      >
        {recording ? "Press keys…" : value}
      </button>
    </Row>
  );
}

function ThemeCard({ label, active, onClick, dark }: { label: string; active: boolean; onClick: () => void; dark?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="overflow-hidden rounded-xl text-left transition-[box-shadow,transform] duration-150 active:scale-[0.98]"
      style={{ boxShadow: `0 0 0 ${active ? 2 : 1}px ${active ? "var(--blue)" : "var(--ring)"}` }}
    >
      <div className="flex h-[88px] justify-center" style={{ background: dark ? "linear-gradient(135deg,#1e293b,#3b1d4a)" : "linear-gradient(135deg,#dbeafe,#f5d0fe)" }}>
        <div className="flex h-[52px] w-[70%] flex-col gap-1.5 rounded-b-xl p-2" style={{ background: dark ? "#000" : "#f5f5f7" }}>
          <div className="h-1.5 w-1/2 rounded-full" style={{ background: dark ? "#333" : "#d4d4d8" }} />
          <div className="flex gap-1.5">
            <div className="h-5 flex-1 rounded-md" style={{ background: dark ? "#1c1c1e" : "#e4e4e7" }} />
            <div className="h-5 flex-1 rounded-md" style={{ background: dark ? "#1c1c1e" : "#e4e4e7" }} />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between px-3 py-2 text-[13px] font-medium" style={{ background: "var(--card)" }}>
        {label}
        <span className="grid h-4 w-4 place-items-center rounded-full" style={{ boxShadow: `inset 0 0 0 ${active ? 5 : 1.5}px ${active ? "var(--blue)" : "var(--faint)"}` }} />
      </div>
    </button>
  );
}

function WinButton({ children, title, onClick, danger }: { children: ReactNode; title: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`grid h-8 w-9 place-items-center rounded-lg transition-colors duration-150 ${danger ? "hover:bg-[#c42b1c] hover:text-white" : "hover:bg-[var(--card-2)]"}`}
      style={{ color: "var(--muted)" }}
    >
      {children}
    </button>
  );
}

/** The PEEKO mark: the gradient pill with two peeking eyes, no background. */
export function PeekoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="pk-g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7B1FFF" />
          <stop offset="0.55" stopColor="#6A3BFF" />
          <stop offset="1" stopColor="#5B8CFF" />
        </linearGradient>
        <mask id="pk-eyes">
          <rect width="648" height="280" fill="#fff" />
          <path d="M173 149 A48 48 0 0 1 269 149 V168 Q269 174 263 174 H179 Q173 174 173 168 Z" fill="#000" />
          <path d="M379 149 A48 48 0 0 1 475 149 V168 Q475 174 469 174 H385 Q379 174 379 168 Z" fill="#000" />
        </mask>
      </defs>
      <g transform="translate(18 300) scale(1.525)">
        <rect width="648" height="280" rx="140" fill="url(#pk-g)" mask="url(#pk-eyes)" />
      </g>
    </svg>
  );
}

function GithubMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
