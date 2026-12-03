mod clipboard;
mod hide;
mod system;
mod tray;
mod widgets;
mod window;

use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // A second launch just opens the existing notch.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = app.emit_to("main", "tray://open", ());
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            app.manage(clipboard::ClipStore::load(data_dir.join("clipboard")));
            clipboard::start_listener(app.handle().clone());
            system::start(app.handle().clone());
            tray::build(app)?;

            app.manage(window::HitZone::default());
            if let Some(w) = app.get_webview_window("main") {
                // one fixed window; the notch morphs inside it and the rest lets clicks through
                window::place(&w)?;
                w.show()?;
            }
            window::start_hit_test(app.handle().clone());
            hide::start(app.handle().clone());
            Ok(())
        })
        // Closing the settings window only hides it, so it opens instantly next time.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "settings" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            window::set_hit_rect,
            window::open_settings,
            window::open_github,
            window::show_statsbar,
            hide::list_window_apps,
            hide::set_ctrl_passthrough,
            hide::foreground_state,
            widgets::sync_widgets,
            clipboard::clip_list,
            clipboard::clip_copy,
            clipboard::clip_delete,
            clipboard::clip_toggle_pin,
            clipboard::clip_clear,
            clipboard::clip_set_paused,
        ])
        .run(tauri::generate_context!())
        .expect("error while running PEEKO");
}
