//! Desktop clock widgets: up to 5 small windows that sit on the desktop (below other windows)
//! and can be dragged anywhere. The page sends the full list; this makes the windows match it.

use serde::Deserialize;
use tauri::{AppHandle, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder};

/// Must match every window in tauri.conf.json: all windows share one WebView2 environment.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";
pub const MAX_WIDGETS: usize = 5;

#[derive(Deserialize)]
pub struct WidgetSpec {
    id: String,
    style: String,
    x: Option<f64>,
    y: Option<f64>,
}

fn size_for(style: &str) -> (f64, f64) {
    let _ = style;
    (380.0, 164.0) // both styles; matches WIDGET_SIZE in src/components/ClockWidget.tsx
}

fn is_safe_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 24 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

/// Create, resize or close widget windows so they match `widgets`.
#[tauri::command]
pub async fn sync_widgets(app: AppHandle, widgets: Vec<WidgetSpec>) -> Result<(), String> {
    let wanted: Vec<&WidgetSpec> = widgets.iter().filter(|w| is_safe_id(&w.id)).take(MAX_WIDGETS).collect();

    // close the ones that were removed
    for (label, win) in app.webview_windows() {
        if let Some(id) = label.strip_prefix("widget-") {
            if !wanted.iter().any(|w| w.id == id) {
                let _ = win.destroy();
            }
        }
    }

    // default spot: a column along the right edge of the primary screen
    let screen_w = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| m.size().width as f64 / m.scale_factor())
        .unwrap_or(1920.0);

    for (i, w) in wanted.iter().enumerate() {
        let label = format!("widget-{}", w.id);
        let (ww, wh) = size_for(&w.style);
        if let Some(win) = app.get_webview_window(&label) {
            let _ = win.set_size(LogicalSize::new(ww, wh));
            continue;
        }
        let x = w.x.unwrap_or(screen_w - ww - 28.0);
        let y = w.y.unwrap_or(64.0 + i as f64 * 176.0);
        WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
            .title("PEEKO clock")
            .additional_browser_args(BROWSER_ARGS)
            .inner_size(ww, wh)
            .position(x, y)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .skip_taskbar(true)
            .always_on_bottom(true)
            .focused(false)
            .disable_drag_drop_handler()
            .build()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
