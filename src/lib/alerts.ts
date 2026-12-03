// Sounds (generated with WebAudio, no files) and Windows notifications.
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { isTauri } from "./bridge";

let ctx: AudioContext | null = null;

/** Soft two-tone chime, repeated `times` times. */
export function chime(times = 3, volume = 0.22) {
  try {
    ctx ??= new AudioContext();
    const c = ctx;
    if (c.state === "suspended") void c.resume();
    const t0 = c.currentTime + 0.02;
    for (let k = 0; k < times; k++) {
      [880, 1318.5].forEach((freq, j) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = t0 + k * 0.7 + j * 0.16;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
        osc.connect(gain).connect(c.destination);
        osc.start(start);
        osc.stop(start + 0.65);
      });
    }
  } catch {
    /* audio not available */
  }
}

let permission: Promise<boolean> | null = null;

export async function notify(title: string, body: string) {
  if (!isTauri) return;
  try {
    permission ??= (async () => (await isPermissionGranted()) || (await requestPermission()) === "granted")();
    if (await permission) sendNotification({ title, body });
  } catch {
    /* ignore */
  }
}
