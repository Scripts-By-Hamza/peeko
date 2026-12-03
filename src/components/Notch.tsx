import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Banknote, Calculator as CalcIcon, ClipboardList, CloudSun, Home as HomeIcon, Pin, PinOff, Settings as SettingsIcon, Timer, X } from "lucide-react";
import { call, isTauri, on } from "../lib/bridge";
import { useSettings } from "../lib/settings";
import { useToast } from "../lib/toast";
import { useStats, useStatsHistory } from "../hooks/useStats";
import { useBatteryWatch } from "../hooks/useBattery";
import { useGlobalShortcuts } from "../hooks/useShortcuts";
import CollapsedBar from "./CollapsedBar";
import ToastView from "./ToastView";
import { IconButton } from "./ui";
import Home from "../tabs/Home";
import Clipboard from "../tabs/Clipboard";
import Timers from "../tabs/Timers";
import Converter from "../tabs/Converter";
import Weather from "../tabs/Weather";
import Calculator from "../tabs/Calculator";

export type TabId = "home" | "clipboard" | "timers" | "converter" | "weather" | "calculator";

/**
 * Notch states (logical px). r = bottom corner radius, ear = the outward top-corner curve.
 * Values follow boring.notch (closed 6/14, open 19/24), scaled for a Windows top edge.
 * The window itself is a fixed 820 x 580 strip (see src-tauri/src/window.rs); only this
 * shape morphs, so the springs run at full frame rate.
 */
const SIZES = {
  collapsed: { w: 300, h: 36, r: 14, ear: 8 },
  toast: { w: 400, h: 64, r: 24, ear: 12 },
  expanded: { w: 740, h: 500, r: 28, ear: 16 },
  /** smart hide: a slim pill flush with the top edge; hover it to bring the notch back */
  line: { w: 132, h: 5, r: 3, ear: 0 },
  /** full screen or hidden with the shortcut: nothing on screen */
  hidden: { w: 132, h: 0, r: 0, ear: 0 },
} as const;
type Mode = keyof typeof SIZES;
const WIN_W = 820;
/** Minimum hover time before the notch opens, and grace time before it closes. */
const HOVER_OPEN_MS = 260;
const HOVER_CLOSE_MS = 180;
/** In smart-hide mode the line must be hovered a little longer, so passing over it on the way to a tab does nothing. */
const PEEK_MS = 450;

/** Sent by src-tauri/src/hide.rs whenever the window in front changes. */
interface Foreground {
  exe: string;
  fullscreen: boolean;
  topTouch: boolean;
}

type OpenBy = "hover" | "click" | "shortcut" | null;

export default function Notch() {
  const { settings, update } = useSettings();
  const { current: toast, show } = useToast();
  const stats = useStats();
  const history = useStatsHistory(stats);
  const session = useBatteryWatch(stats?.battery ?? null, settings, show);

  const [openBy, setOpenBy] = useState<OpenBy>(null);
  const [pinned, setPinned] = useState(false);
  const [tab, setTab] = useState<TabId>("home");
  const [hovered, setHovered] = useState(false);
  const [fg, setFg] = useState<Foreground>({ exe: "", fullscreen: false, topTouch: false });
  const [manualHidden, setManualHidden] = useState(false);
  const [peek, setPeek] = useState(false);

  // ---- smart hide ----
  const smartOn = settings.smartHide !== "off";
  const listed = !!fg.exe && settings.hideApps.includes(fg.exe);
  const hideAll = manualHidden || (fg.fullscreen && (smartOn || listed));
  const lineOnly = !hideAll && ((settings.smartHide === "maximized" && fg.topTouch) || listed);

  const mode: Mode = openBy
    ? "expanded"
    : toast && !hideAll
      ? "toast"
      : hideAll
        ? "hidden"
        : lineOnly && !peek
          ? "line"
          : "collapsed";
  const prevMode = useRef<Mode>("collapsed");
  const [dir, setDir] = useState<"open" | "close">("open");

  // refs for event handlers
  const st = useRef({ openBy, pinned, hovering: false, lineOnly, peek });
  st.current.openBy = openBy;
  st.current.pinned = pinned;
  st.current.lineOnly = lineOnly;
  st.current.peek = peek;
  const hoverTimer = useRef<number | undefined>(undefined);
  const peekTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ---- spring direction + hit rect for the click-through window ----
  useEffect(() => {
    const t = SIZES[mode];
    const p = SIZES[prevMode.current];
    const growing = t.w * t.h >= p.w * p.h;
    prevMode.current = mode;
    setDir(growing ? "open" : "close");
    const rect = () => {
      if (mode === "hidden") return { x: 0, y: 0, w: 0, h: 0 };
      // the line is tiny: give it a slightly bigger target (still only 6 px tall, so tabs stay clickable)
      if (mode === "line") return { x: (WIN_W - 180) / 2, y: 0, w: 180, h: 6 };
      const pad = mode === "collapsed" ? 4 : 0;
      return { x: (WIN_W - t.w) / 2 - t.ear, y: 0, w: t.w + t.ear * 2, h: t.h + pad };
    };
    // Grow the hit zone at once; shrink it only after the close spring, so the cursor isn't dropped mid-animation.
    if (growing) {
      void call("set_hit_rect", rect()).catch(() => {});
      return;
    }
    const id = window.setTimeout(() => void call("set_hit_rect", rect()).catch(() => {}), 480);
    return () => clearTimeout(id);
  }, [mode]);

  const close = useCallback(() => {
    clearTimeout(closeTimer.current);
    clearTimeout(hoverTimer.current);
    setOpenBy(null);
    setPinned(false);
  }, []);

  const open = useCallback((by: Exclude<OpenBy, null>, t?: TabId) => {
    clearTimeout(closeTimer.current);
    if (t) setTab(t);
    setOpenBy((prev) => (prev && prev !== "hover" ? prev : by));
    if (by !== "hover" && isTauri) void getCurrentWindow().setFocus();
  }, []);

  /** Shortcut / tray behaviour: open on that tab, or close if it is already showing. */
  const toggleTab = useCallback(
    (t?: TabId) => {
      if (st.current.openBy && (!t || t === tab)) close();
      else open("shortcut", t);
    },
    [tab, open, close],
  );

  // ---- mouse ----
  // Only counts when our window really has keyboard focus (autoFocus inputs get "focused"
  // even when the window itself isn't, e.g. when opened by hover).
  const isTyping = () => {
    const el = document.activeElement;
    return document.hasFocus() && !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");
  };
  const startHoverOpen = () => {
    if (!st.current.openBy && settingsRef.current.openOn === "hover") hoverTimer.current = window.setTimeout(() => open("hover"), HOVER_OPEN_MS);
  };
  const onEnter = () => {
    st.current.hovering = true;
    setHovered(true);
    clearTimeout(closeTimer.current);
    // smart hide: the line first grows back into the closed notch, then opens as usual
    if (st.current.lineOnly && !st.current.peek && !st.current.openBy) {
      peekTimer.current = window.setTimeout(() => {
        setPeek(true);
        startHoverOpen();
      }, PEEK_MS);
      return;
    }
    startHoverOpen();
  };
  const onLeave = () => {
    st.current.hovering = false;
    setHovered(false);
    clearTimeout(hoverTimer.current);
    clearTimeout(peekTimer.current);
    if (st.current.openBy === "hover" && !st.current.pinned && !isTyping()) closeTimer.current = window.setTimeout(close, HOVER_CLOSE_MS);
    if (st.current.peek) window.setTimeout(() => !st.current.hovering && !st.current.openBy && setPeek(false), HOVER_CLOSE_MS);
  };
  const hoverRef = useRef({ onEnter, onLeave });
  hoverRef.current = { onEnter, onLeave };

  // In the app, hover comes from the cursor poll in Rust (the window is click-through).
  useEffect(() => {
    if (!isTauri) return;
    return on<boolean>("notch://hover", (inside) => (inside ? hoverRef.current.onEnter() : hoverRef.current.onLeave()));
  }, []);

  // ---- smart hide: what is in front ----
  useEffect(() => {
    if (!isTauri) return;
    void call<Foreground>("foreground_state").then(setFg).catch(() => {});
    return on<Foreground>("notch://foreground", setFg);
  }, []);

  // when the panel closes while peeking from the line, go back to the line
  useEffect(() => {
    if (!openBy && peek && !st.current.hovering) setPeek(false);
  }, [openBy, peek]);

  // hold Ctrl to click through the closed notch (never while the panel is open)
  useEffect(() => {
    void call("set_ctrl_passthrough", { enabled: settings.ctrlClickThrough && mode !== "expanded" }).catch(() => {});
  }, [settings.ctrlClickThrough, mode]);

  // ---- desktop clock widgets ----
  useEffect(() => {
    const specs = settings.widgets.map((w) => {
      let pos: { x?: number; y?: number } = {};
      try {
        pos = JSON.parse(localStorage.getItem(`nb.widget.${w.id}`) ?? "{}");
      } catch {
        /* ignore */
      }
      return { id: w.id, style: w.style, x: pos.x ?? null, y: pos.y ?? null };
    });
    void call("sync_widgets", { widgets: specs }).catch(() => {});
  }, [settings.widgets]);

  // ---- focus loss / Esc ----
  useEffect(() => {
    if (!isTauri) return;
    let un: (() => void) | undefined;
    getCurrentWindow()
      .onFocusChanged(({ payload: focused }) => {
        const s = st.current;
        if (!focused && s.openBy && !s.pinned && !s.hovering) close();
      })
      .then((u) => (un = u));
    return () => un?.();
  }, [close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && st.current.openBy) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  // ---- global shortcuts ----
  const sc = settings.shortcuts;
  useGlobalShortcuts(
    {
      [sc.toggle]: () => toggleTab(),
      [sc.clipboard]: () => toggleTab("clipboard"),
      [sc.calculator]: () => toggleTab("calculator"),
      [sc.hide]: () => {
        close();
        setManualHidden((h) => !h);
      },
    },
    (accel) => show({ icon: <X size={18} />, title: "Shortcut not available", sub: `${accel} is used by another app`, tone: "red" }),
  );

  // ---- tray menu ----
  const toggleRef = useRef(toggleTab);
  toggleRef.current = toggleTab;
  useEffect(() => {
    const offs = [
      on("tray://open", () => {
        setManualHidden(false);
        open("shortcut");
      }),
      on("tray://statsbar", () => update({ statsBar: !settingsRef.current.statsBar })),
    ];
    return () => offs.forEach((f) => f());
  }, [open, update]);

  // ---- floating stats bar window ----
  useEffect(() => {
    void call("show_statsbar", { show: settings.statsBar }).catch(() => {});
  }, [settings.statsBar]);

  const size = SIZES[mode];
  const notchBg = mode === "expanded" ? "var(--panel)" : `rgba(0,0,0,${settings.opacity})`;

  return (
    <div className={`flex h-full w-full justify-center ${settings.theme === "light" ? "light" : ""}`}>
      <div
        className="notch"
        data-mode={mode}
        data-dir={dir}
        data-hover={hovered}
        onMouseEnter={isTauri ? undefined : onEnter}
        onMouseLeave={isTauri ? undefined : onLeave}
        onClick={() => {
          // Click mode (and a quicker way in hover mode): a click on the closed notch opens it.
          if (!st.current.openBy) {
            clearTimeout(hoverTimer.current);
            open("click");
          }
        }}
        style={
          {
            width: size.w,
            height: size.h,
            "--r": `${size.r}px`,
            "--ear": `${size.ear}px`,
            "--notch-bg": notchBg,
          } as React.CSSProperties
        }
      >
        <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: "0 0 var(--r) var(--r)" }}>
          {mode === "line" && <span aria-hidden className="notch-line" />}
          {mode === "collapsed" && <CollapsedBar stats={stats} settings={settings} width={SIZES.collapsed.w} height={SIZES.collapsed.h} />}
          {mode === "toast" && toast && <ToastView key={toast.id} t={toast} width={SIZES.toast.w} height={SIZES.toast.h} />}
          {mode === "expanded" && (
            <Panel
              tab={tab}
              setTab={setTab}
              pinned={pinned}
              setPinned={setPinned}
              onClose={close}
              banner={toast ? <ToastView key={toast.id} t={toast} compact /> : null}
            >
              {tab === "home" && <Home stats={stats} history={history} session={session} go={setTab} />}
              {tab === "clipboard" && <Clipboard />}
              {tab === "timers" && <Timers />}
              {tab === "converter" && <Converter />}
              {tab === "weather" && <Weather />}
              {tab === "calculator" && <Calculator />}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

const TABS: { id: TabId; label: string; icon: ReactNode; feature?: keyof ReturnType<typeof useSettings>["settings"]["features"] }[] = [
  { id: "home", label: "Home", icon: <HomeIcon size={15} /> },
  { id: "clipboard", label: "Clipboard", icon: <ClipboardList size={15} />, feature: "clipboard" },
  { id: "timers", label: "Timers", icon: <Timer size={15} />, feature: "timers" },
  { id: "converter", label: "Currency", icon: <Banknote size={15} />, feature: "converter" },
  { id: "weather", label: "Weather", icon: <CloudSun size={15} />, feature: "weather" },
  { id: "calculator", label: "Calculator", icon: <CalcIcon size={15} />, feature: "calculator" },
];

function Panel({
  tab,
  setTab,
  pinned,
  setPinned,
  onClose,
  banner,
  children,
}: {
  tab: TabId;
  setTab: (t: TabId) => void;
  pinned: boolean;
  setPinned: (v: boolean) => void;
  onClose: () => void;
  banner: ReactNode;
  children: ReactNode;
}) {
  // Close the panel first, so it doesn't sit on top of the settings window.
  const onSettings = () => {
    onClose();
    void call("open_settings").catch(() => window.open("/?view=settings", "_blank", "width=820,height=560"));
  };
  const { settings } = useSettings();
  const tabs = TABS.filter((t) => !t.feature || settings.features[t.feature]);

  // sliding pill behind the active tab
  const bar = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [tab, tabs.length]);

  return (
    <div className="view view-in flex flex-col" style={{ width: SIZES.expanded.w, height: SIZES.expanded.h, color: "var(--text)" }}>
      <div className="flex items-center gap-1 px-3 pt-3 pb-2.5">
        <div ref={bar} role="tablist" className="relative flex flex-1 items-center gap-0.5">
          {pill && (
            <span
              aria-hidden
              className="surface absolute top-0 h-8 rounded-[10px] transition-[transform,width] duration-300"
              style={{ width: pill.w, transform: `translateX(${pill.x}px)`, background: "var(--card-2)", transitionTimingFunction: "var(--spring-open)" }}
            />
          )}
          {tabs.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                data-tab={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={t.label}
                aria-label={t.label}
                onClick={() => setTab(t.id)}
                className="relative z-[1] flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] transition-colors duration-150 hover:text-[var(--text)] active:scale-[0.96]"
                style={{ color: active ? "var(--text)" : "var(--muted)" }}
              >
                {t.icon}
                {active && <span className="font-semibold">{t.label}</span>}
              </button>
            );
          })}
        </div>
        <IconButton title={pinned ? "Unpin (closes when mouse leaves)" : "Keep open"} active={pinned} onClick={() => setPinned(!pinned)}>
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </IconButton>
        <IconButton title="Settings" onClick={onSettings}>
          <SettingsIcon size={15} />
        </IconButton>
        <IconButton title="Close (Esc)" onClick={onClose}>
          <X size={15} />
        </IconButton>
      </div>
      {/* notices float over the tab bar for a few seconds instead of pushing the content down */}
      {banner && (
        <div className="surface absolute top-1.5 right-3 left-3 z-10 h-11 overflow-hidden rounded-[14px] shadow-[0_8px_24px_-8px_rgba(0,0,0,.8)]" style={{ background: "#151517" }}>
          {banner}
        </div>
      )}
      <div key={tab} className="fade-in min-h-0 flex-1 px-3 pb-3">{children}</div>
    </div>
  );
}
