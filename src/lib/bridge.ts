// Thin wrapper over Tauri's invoke/listen.
// In a normal browser (UI preview, no Tauri) it serves fake data so the UI can be checked.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ClipItem, Stats } from "./types";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function call<T = void>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) return mockCall(cmd, args) as T;
  return invoke<T>(cmd, args);
}

/** Subscribe to a backend event. Returns an unsubscribe function. */
export function on<T>(event: string, cb: (payload: T) => void): () => void {
  if (!isTauri) return mockOn(event, cb as (p: unknown) => void);
  let unlisten: (() => void) | null = null;
  let dead = false;
  listen<T>(event, (e) => cb(e.payload)).then((u) => {
    if (dead) u();
    else unlisten = u;
  });
  return () => {
    dead = true;
    unlisten?.();
  };
}

// ---------------- browser mock ----------------

const listeners = new Map<string, Set<(p: unknown) => void>>();
let mockStarted = false;
const mock = { percent: 46, plugged: true };
let mockClips: ClipItem[] = [
  { id: 6, kind: "text", text: "https://github.com/tauri-apps/tauri", imagePath: null, width: null, height: null, pinned: true, created: Date.now() - 60_000 },
  { id: 5, kind: "text", text: "Meeting moved to 4:30 pm - room 2B", imagePath: null, width: null, height: null, pinned: false, created: Date.now() - 300_000 },
  { id: 4, kind: "text", text: "const total = items.reduce((s, i) => s + i.price, 0);", imagePath: null, width: null, height: null, pinned: false, created: Date.now() - 3_600_000 },
  { id: 3, kind: "text", text: "Order #48213 shipped via TCS, tracking 7741 0092 1183", imagePath: null, width: null, height: null, pinned: false, created: Date.now() - 7_200_000 },
];

function emitMock(event: string, payload: unknown) {
  listeners.get(event)?.forEach((cb) => cb(payload));
}

function startMock() {
  if (mockStarted) return;
  mockStarted = true;
  const tick = () => {
    if (mock.plugged) mock.percent = Math.min(100, mock.percent + 0.4);
    else mock.percent = Math.max(1, mock.percent - 0.1);
    const s: Stats = {
      cpu: 8 + Math.random() * 35,
      memUsed: 5.1e9 + Math.random() * 3e8,
      memTotal: 8.4e9,
      netDown: Math.random() * 2.4e6,
      netUp: Math.random() * 3e5,
      diskUsed: 182e9,
      diskTotal: 256e9,
      battery: {
        percent: mock.percent,
        plugged: mock.plugged,
        charging: mock.plugged && mock.percent < 100,
        full: mock.percent >= 100,
        watts: mock.plugged ? 31.6 : 8.9,
        secsToFull: mock.plugged ? (100 - mock.percent) * 75 : null,
        secsToEmpty: mock.plugged ? null : mock.percent * 380,
      },
    };
    emitMock("sys://stats", s);
  };
  setTimeout(tick, 50);
  setInterval(tick, 2000);
  // Dev helpers for the browser console: __nb.plug(false), __nb.copy("hi")
  (window as unknown as Record<string, unknown>).__nb = {
    plug(v: boolean) {
      mock.plugged = v;
      tick();
    },
    copy(text: string) {
      mockClips = [{ id: Date.now(), kind: "text", text, imagePath: null, width: null, height: null, pinned: false, created: Date.now() }, ...mockClips];
      emitMock("clip://updated", mockClips);
    },
  };
}

function mockOn(event: string, cb: (p: unknown) => void) {
  startMock();
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(cb);
  return () => listeners.get(event)?.delete(cb);
}

async function mockCall(cmd: string, args?: Record<string, unknown>): Promise<unknown> {
  const id = args?.id as number | undefined;
  switch (cmd) {
    case "clip_list":
      return mockClips;
    case "clip_delete":
      mockClips = mockClips.filter((c) => c.id !== id);
      break;
    case "clip_toggle_pin":
      mockClips = mockClips.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c));
      break;
    case "clip_clear":
      mockClips = mockClips.filter((c) => c.pinned);
      break;
    case "clip_copy": {
      const c = mockClips.find((x) => x.id === id);
      if (c?.text) await navigator.clipboard?.writeText(c.text).catch(() => {});
      return;
    }
    case "list_window_apps":
      return [
        { exe: "chrome.exe", title: "Google Chrome" },
        { exe: "code.exe", title: "Visual Studio Code" },
        { exe: "spotify.exe", title: "Spotify" },
        { exe: "figma.exe", title: "Figma" },
      ];
    default:
      return;
  }
  emitMock("clip://updated", mockClips);
}
