//! Notch window: one fixed, transparent window across the top-centre of the primary screen.
//!
//! The window never resizes. The notch shape morphs inside it with CSS springs, and
//! everything around the shape lets clicks through to the apps below: the window ignores
//! the mouse by default, and a thread polls the cursor and turns mouse input back on only
//! while it is over the hit rect the page reports. Hover is sent to the page as
//! `notch://hover`, because a click-through webview gets no mouse events.

use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, WebviewWindow};

/// Fixed window size in logical px: the open panel (740 x 500), its spring overshoot and shadow.
pub const WIN_W: f64 = 820.0;
pub const WIN_H: f64 = 580.0;

/// Hit zone in CSS px, relative to the window's top-left corner.
#[derive(Clone, Copy, Default, Deserialize)]
pub struct HitRect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl HitRect {
    fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x && x <= self.x + self.w && y >= self.y && y <= self.y + self.h
    }
}

pub struct HitZone(pub Mutex<HitRect>);

impl Default for HitZone {
    fn default() -> Self {
        // closed notch until the page reports its real size
        Self(Mutex::new(HitRect { x: (WIN_W - 320.0) / 2.0, y: 0.0, w: 320.0, h: 40.0 }))
    }
}

/// Place the fixed window centred at the very top of the primary monitor.
pub fn place(window: &WebviewWindow) -> tauri::Result<()> {
    let monitor = match window.primary_monitor()? {
        Some(m) => Some(m),
        None => window.current_monitor()?,
    };
    window.set_size(LogicalSize::new(WIN_W, WIN_H))?;
    if let Some(m) = monitor {
        let scale = m.scale_factor();
        let pos = m.position();
        let screen_w = m.size().width as f64 / scale;
        let x = pos.x as f64 / scale + (screen_w - WIN_W) / 2.0;
        window.set_position(LogicalPosition::new(x.round(), pos.y as f64 / scale))?;
    }
    Ok(())
}

/// The page reports where the notch is (CSS px inside the window).
#[tauri::command]
pub fn set_hit_rect(zone: State<HitZone>, x: f64, y: f64, w: f64, h: f64) {
    if let Ok(mut r) = zone.0.lock() {
        *r = HitRect { x, y, w, h };
    }
}

/// Start click-through and the cursor poll for the notch window.
pub fn start_hit_test(app: AppHandle) {
    let Some(win) = app.get_webview_window("main") else { return };
    let _ = win.set_ignore_cursor_events(true);
    thread::spawn(move || {
        let mut inside = false;
        let mut last_top = Instant::now();
        loop {
            thread::sleep(Duration::from_millis(16));
            let (Ok(cursor), Ok(pos), Ok(scale)) = (app.cursor_position(), win.outer_position(), win.scale_factor()) else {
                continue;
            };
            let lx = (cursor.x - pos.x as f64) / scale;
            let ly = (cursor.y - pos.y as f64) / scale;
            let now_inside = app
                .state::<HitZone>()
                .0
                .lock()
                .map(|r| r.contains(lx, ly))
                .unwrap_or(false)
                // hold Ctrl to click through the closed notch to whatever is under it
                && !crate::hide::ctrl_held();
            if now_inside != inside {
                inside = now_inside;
                let _ = win.set_ignore_cursor_events(!inside);
                let _ = app.emit_to("main", "notch://hover", inside);
            }
            // Windows can drop "topmost" after some full-screen apps; re-assert it now and then.
            if last_top.elapsed() > Duration::from_secs(3) {
                last_top = Instant::now();
                let _ = win.set_always_on_top(true);
            }
        }
    });
}

#[tauri::command]
pub fn show_statsbar(app: AppHandle, show: bool) {
    if let Some(w) = app.get_webview_window("statsbar") {
        if show {
            let _ = w.show();
            let _ = w.set_always_on_top(true);
        } else {
            let _ = w.hide();
        }
    }
}

/// Show the settings window (it is created hidden at start and only hidden on close).
#[tauri::command]
pub fn open_settings(app: AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Open the author's GitHub page in the default browser (fixed URL, never from the page).
#[tauri::command]
pub fn open_github() {
    const URL: &str = "https://github.com/Scripts-By-Hamza";
    let _ = std::process::Command::new("explorer").arg(URL).spawn();
}
