import { useEffect, useRef } from "react";
import { register, unregister } from "@tauri-apps/plugin-global-shortcut";
import { isTauri } from "../lib/bridge";

/**
 * Registers system-wide shortcuts. `map` is { "Ctrl+Alt+N": handler }.
 * Re-registers when the shortcut strings change. Calls onError for shortcuts already taken.
 */
export function useGlobalShortcuts(map: Record<string, () => void>, onError?: (accel: string) => void) {
  const handlers = useRef(map);
  handlers.current = map;
  const keys = Object.keys(map).filter(Boolean).join("|");

  useEffect(() => {
    if (!isTauri) return;
    const accels = keys.split("|").filter(Boolean);
    const done: string[] = [];
    let dead = false;
    (async () => {
      for (const accel of accels) {
        try {
          await register(accel, (e) => {
            if (e.state === "Pressed") handlers.current[accel]?.();
          });
          if (dead) await unregister(accel);
          else done.push(accel);
        } catch {
          onError?.(accel);
        }
      }
    })();
    return () => {
      dead = true;
      done.forEach((a) => void unregister(a).catch(() => {}));
    };
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
}

const CODE_NAMES: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
};

/** Turns a keydown event into "Ctrl+Alt+K" (null for modifier-only presses). */
export function eventToAccelerator(e: KeyboardEvent | React.KeyboardEvent): string | null {
  const code = e.code;
  let key: string | null = null;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit\d$/.test(code)) key = code.slice(5);
  else if (/^F\d{1,2}$/.test(code)) key = code;
  else if (CODE_NAMES[code]) key = CODE_NAMES[code];
  if (!key) return null;
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean);
  if (!mods.length && !/^F\d/.test(key)) return null;
  return [...mods, key].join("+");
}
