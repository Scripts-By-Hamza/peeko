//! Smart hide: watches the window in front and tells the page when it covers the top of the
//! primary screen (maximized / snapped to the top) or fills it (full screen), and which app it
//! is. The page decides what to do with that, using the user's settings.
//! Also lists the apps that have windows open, for the "always hide in these apps" picker.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTOPRIMARY};
use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClassNameW, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, GWL_EXSTYLE, GW_OWNER, WS_EX_TOOLWINDOW,
};

/// What the window in front is doing, as far as the notch cares.
#[derive(Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Foreground {
    /// lower-case exe name, e.g. "chrome.exe" ("" for the desktop or unknown)
    exe: String,
    /// fills the whole primary screen (videos, games, F11)
    fullscreen: bool,
    /// maximized, or its top edge sits at the top of the screen under the notch
    top_touch: bool,
}

/// Hold Ctrl to click through the closed notch (the page turns this on and off).
static CTRL_PASSTHROUGH: AtomicBool = AtomicBool::new(true);

pub fn ctrl_held() -> bool {
    CTRL_PASSTHROUGH.load(Ordering::Relaxed) && (unsafe { GetAsyncKeyState(VK_CONTROL as i32) } as u16 & 0x8000) != 0
}

#[tauri::command]
pub fn set_ctrl_passthrough(enabled: bool) {
    CTRL_PASSTHROUGH.store(enabled, Ordering::Relaxed);
}

/// Last state, so a page that (re)loads can ask for it.
static LAST: Mutex<Option<Foreground>> = Mutex::new(None);

#[tauri::command]
pub fn foreground_state() -> Foreground {
    LAST.lock().ok().and_then(|g| g.clone()).unwrap_or_default()
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let me = std::process::id();
        loop {
            thread::sleep(Duration::from_millis(350));
            let Some(now) = (unsafe { read_foreground(me) }) else { continue };
            let changed = LAST
                .lock()
                .map(|mut g| {
                    let changed = g.as_ref() != Some(&now);
                    *g = Some(now.clone());
                    changed
                })
                .unwrap_or(false);
            if changed {
                let _ = app.emit_to("main", "notch://foreground", now);
            }
        }
    });
}

/// None = keep the last state (one of our own windows is in front, e.g. the open notch or settings).
unsafe fn read_foreground(me: u32) -> Option<Foreground> {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_null() {
            return Some(Foreground::default());
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(fg, &mut pid);
        if pid == me {
            return None;
        }
        // desktop and taskbar: nothing covers the notch
        let class = class_name(fg);
        if matches!(class.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
            return Some(Foreground::default());
        }
        let exe = exe_name(pid);
        if IsIconic(fg) != 0 {
            return Some(Foreground { exe, ..Default::default() });
        }

        // only the primary monitor has the notch
        let primary = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        if MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST) != primary {
            return Some(Foreground { exe, ..Default::default() });
        }
        let mut mi: MONITORINFO = std::mem::zeroed();
        mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        GetMonitorInfoW(primary, &mut mi);
        let mut r: RECT = std::mem::zeroed();
        GetWindowRect(fg, &mut r);
        let m = mi.rcMonitor;

        let fullscreen = r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom;
        // the notch area: the middle 40% of the screen's top edge
        let mid = (m.left + m.right) / 2;
        let half = (m.right - m.left) / 5;
        let over_notch = r.left < mid + half && r.right > mid - half;
        let top_touch = !fullscreen && over_notch && (IsZoomed(fg) != 0 || r.top <= mi.rcWork.top + 8);
        Some(Foreground { exe, fullscreen, top_touch })
    }
}

unsafe fn class_name(h: HWND) -> String {
    let mut buf = [0u16; 64];
    let n = unsafe { GetClassNameW(h, buf.as_mut_ptr(), buf.len() as i32) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

unsafe fn exe_name(pid: u32) -> String {
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return String::new();
        }
        let mut buf = [0u16; 520];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, buf.as_mut_ptr(), &mut len);
        CloseHandle(h);
        if ok == 0 {
            return String::new();
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        path.rsplit('\\').next().unwrap_or("").to_lowercase()
    }
}

#[derive(Serialize)]
pub struct WindowApp {
    exe: String,
    title: String,
}

/// Apps with a normal window open right now (one entry per exe), for the hide-list picker.
#[tauri::command]
pub fn list_window_apps() -> Vec<WindowApp> {
    let mut found: BTreeMap<String, String> = BTreeMap::new();
    unsafe {
        EnumWindows(Some(collect), &mut found as *mut _ as LPARAM);
    }
    found.into_iter().map(|(exe, title)| WindowApp { exe, title }).collect()
}

unsafe extern "system" fn collect(h: HWND, lp: LPARAM) -> i32 {
    unsafe {
        let found = &mut *(lp as *mut BTreeMap<String, String>);
        if IsWindowVisible(h) == 0 || !GetWindow(h, GW_OWNER).is_null() {
            return 1;
        }
        if (GetWindowLongW(h, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW != 0 {
            return 1;
        }
        let len = GetWindowTextLengthW(h);
        if len == 0 {
            return 1;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, &mut pid);
        if pid == std::process::id() {
            return 1;
        }
        let exe = exe_name(pid);
        if exe.is_empty() || matches!(exe.as_str(), "explorer.exe" | "textinputhost.exe" | "applicationframehost.exe" | "systemsettings.exe") {
            return 1;
        }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(h, buf.as_mut_ptr(), buf.len() as i32);
        let title = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
        found.entry(exe).or_insert(title);
        1
    }
}
