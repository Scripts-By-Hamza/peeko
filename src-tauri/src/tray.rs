//! System tray icon and menu. Menu actions are forwarded to the notch window as events.

use tauri::{
    App, Emitter,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

pub fn build(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open notch", true, None::<&str>)?;
    let stats = MenuItem::with_id(app, "statsbar", "Show / hide stats bar", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit PEEKO", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &stats, &settings, &sep, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("PEEKO")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quit" => app.exit(0),
            "settings" => crate::window::open_settings(app.clone()),
            id => {
                let _ = app.emit_to("main", &format!("tray://{id}"), ());
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = tray.app_handle().emit_to("main", "tray://open", ());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
