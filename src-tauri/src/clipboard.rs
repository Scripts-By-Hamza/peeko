//! Clipboard history.
//! Listens for clipboard changes (Windows clipboard format listener), saves text and images,
//! skips content that password managers mark as private, and persists to the app data folder.

use serde::{Deserialize, Serialize};
use std::{
    borrow::Cow,
    collections::hash_map::DefaultHasher,
    fs,
    hash::{Hash, Hasher},
    io::BufWriter,
    path::PathBuf,
    sync::Mutex,
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, State};

const MAX_ITEMS: usize = 200;
const MAX_TEXT_BYTES: usize = 200_000;
const MAX_IMAGE_PIXELS: usize = 4096 * 4096;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClipItem {
    pub id: u64,
    /// "text" | "image"
    pub kind: String,
    pub text: Option<String>,
    pub image_path: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub hash: u64,
    pub pinned: bool,
    /// unix milliseconds
    pub created: u64,
}

pub struct ClipStore {
    items: Mutex<Vec<ClipItem>>,
    dir: PathBuf,
    paused: Mutex<bool>,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn hash_bytes(b: &[u8]) -> u64 {
    let mut h = DefaultHasher::new();
    b.hash(&mut h);
    h.finish()
}

impl ClipStore {
    pub fn load(dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(dir.join("img"));
        let items: Vec<ClipItem> = fs::read_to_string(dir.join("history.json"))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { items: Mutex::new(items), dir, paused: Mutex::new(false) }
    }

    fn save(&self, items: &[ClipItem]) {
        if let Ok(json) = serde_json::to_string(items) {
            let tmp = self.dir.join("history.json.tmp");
            if fs::write(&tmp, json).is_ok() {
                let _ = fs::rename(&tmp, self.dir.join("history.json"));
            }
        }
    }

    fn snapshot(&self) -> Vec<ClipItem> {
        self.items.lock().map(|i| i.clone()).unwrap_or_default()
    }

    /// Insert at top; an identical existing item is moved to the top instead (keeps its pin).
    fn push(&self, mut item: ClipItem) {
        let Ok(mut items) = self.items.lock() else { return };
        if let Some(pos) = items.iter().position(|i| i.hash == item.hash && i.kind == item.kind) {
            let mut existing = items.remove(pos);
            existing.created = item.created;
            // drop the duplicate image file we just wrote
            if let (Some(new_p), Some(old_p)) = (&item.image_path, &existing.image_path) {
                if new_p != old_p {
                    let _ = fs::remove_file(new_p);
                }
            }
            item = existing;
        }
        items.insert(0, item);
        // trim oldest unpinned
        while items.iter().filter(|i| !i.pinned).count() > MAX_ITEMS {
            if let Some(pos) = items.iter().rposition(|i| !i.pinned) {
                let gone = items.remove(pos);
                if let Some(p) = gone.image_path {
                    let _ = fs::remove_file(p);
                }
            } else {
                break;
            }
        }
        self.save(&items);
    }
}

// ---- privacy: formats used by password managers / apps to opt out ----

#[cfg(windows)]
fn is_excluded() -> bool {
    use clipboard_win::{is_format_avail, register_format};
    for name in ["ExcludeClipboardContentFromMonitorProcessing", "Clipboard Viewer Ignore"] {
        if let Some(f) = register_format(name) {
            if is_format_avail(f.get()) {
                return true;
            }
        }
    }
    for name in ["CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"] {
        if let Some(f) = register_format(name) {
            if is_format_avail(f.get()) {
                if let Ok(_guard) = clipboard_win::Clipboard::new_attempts(5) {
                    let mut buf = [0u8; 4];
                    if let Ok(n) = clipboard_win::raw::get(f.get(), &mut buf) {
                        if n >= 4 && u32::from_le_bytes(buf) == 0 {
                            return true;
                        }
                    }
                }
            }
        }
    }
    false
}

#[cfg(not(windows))]
fn is_excluded() -> bool {
    false
}

fn capture(app: &AppHandle) {
    let store = app.state::<ClipStore>();
    if store.paused.lock().map(|p| *p).unwrap_or(false) {
        return;
    }
    // Give the source app a moment to finish writing all formats.
    thread::sleep(Duration::from_millis(60));
    if is_excluded() {
        return;
    }
    let Ok(mut cb) = arboard::Clipboard::new() else { return };

    if let Ok(text) = cb.get_text() {
        if text.trim().is_empty() || text.len() > MAX_TEXT_BYTES {
            return;
        }
        let item = ClipItem {
            id: now_ms(),
            kind: "text".into(),
            hash: hash_bytes(text.as_bytes()),
            text: Some(text),
            image_path: None,
            width: None,
            height: None,
            pinned: false,
            created: now_ms(),
        };
        store.push(item);
    } else if let Ok(img) = cb.get_image() {
        if img.width * img.height > MAX_IMAGE_PIXELS || img.bytes.is_empty() {
            return;
        }
        let id = now_ms();
        let hash = hash_bytes(&img.bytes);
        let path = store.dir.join("img").join(format!("{id}.png"));
        if write_png(&path, img.width as u32, img.height as u32, &img.bytes).is_err() {
            return;
        }
        store.push(ClipItem {
            id,
            kind: "image".into(),
            text: None,
            image_path: Some(path.to_string_lossy().into_owned()),
            width: Some(img.width as u32),
            height: Some(img.height as u32),
            hash,
            pinned: false,
            created: id,
        });
    } else {
        return;
    }
    let _ = app.emit("clip://updated", store.snapshot());
}

fn write_png(path: &PathBuf, w: u32, h: u32, rgba: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    let file = fs::File::create(path)?;
    let mut enc = png::Encoder::new(BufWriter::new(file), w, h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut writer = enc.write_header()?;
    writer.write_image_data(rgba)?;
    Ok(())
}

fn read_png(path: &str) -> Result<(usize, usize, Vec<u8>), Box<dyn std::error::Error>> {
    let decoder = png::Decoder::new(fs::File::open(path)?);
    let mut reader = decoder.read_info()?;
    let mut buf = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buf)?;
    buf.truncate(info.buffer_size());
    Ok((info.width as usize, info.height as usize, buf))
}

struct Handler {
    app: AppHandle,
}

impl clipboard_master::ClipboardHandler for Handler {
    fn on_clipboard_change(&mut self) -> clipboard_master::CallbackResult {
        capture(&self.app);
        clipboard_master::CallbackResult::Next
    }

    fn on_clipboard_error(&mut self, _error: std::io::Error) -> clipboard_master::CallbackResult {
        clipboard_master::CallbackResult::Next
    }
}

pub fn start_listener(app: AppHandle) {
    thread::spawn(move || {
        if let Ok(mut master) = clipboard_master::Master::new(Handler { app }) {
            let _ = master.run();
        }
    });
}

// ---- commands ----

#[tauri::command]
pub fn clip_list(store: State<'_, ClipStore>) -> Vec<ClipItem> {
    store.snapshot()
}

#[tauri::command]
pub fn clip_copy(store: State<'_, ClipStore>, id: u64) -> Result<(), String> {
    let item = store
        .snapshot()
        .into_iter()
        .find(|i| i.id == id)
        .ok_or("item not found")?;
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    match item.kind.as_str() {
        "text" => cb.set_text(item.text.unwrap_or_default()).map_err(|e| e.to_string()),
        _ => {
            let path = item.image_path.ok_or("no image")?;
            let (w, h, bytes) = read_png(&path).map_err(|e| e.to_string())?;
            cb.set_image(arboard::ImageData { width: w, height: h, bytes: Cow::Owned(bytes) })
                .map_err(|e| e.to_string())
        }
    }
}

#[tauri::command]
pub fn clip_delete(app: AppHandle, store: State<'_, ClipStore>, id: u64) {
    if let Ok(mut items) = store.items.lock() {
        if let Some(pos) = items.iter().position(|i| i.id == id) {
            let gone = items.remove(pos);
            if let Some(p) = gone.image_path {
                let _ = fs::remove_file(p);
            }
        }
        store.save(&items);
    }
    let _ = app.emit("clip://updated", store.snapshot());
}

#[tauri::command]
pub fn clip_toggle_pin(app: AppHandle, store: State<'_, ClipStore>, id: u64) {
    if let Ok(mut items) = store.items.lock() {
        if let Some(i) = items.iter_mut().find(|i| i.id == id) {
            i.pinned = !i.pinned;
        }
        store.save(&items);
    }
    let _ = app.emit("clip://updated", store.snapshot());
}

/// Removes everything except pinned items.
#[tauri::command]
pub fn clip_clear(app: AppHandle, store: State<'_, ClipStore>) {
    if let Ok(mut items) = store.items.lock() {
        for i in items.iter().filter(|i| !i.pinned) {
            if let Some(p) = &i.image_path {
                let _ = fs::remove_file(p);
            }
        }
        items.retain(|i| i.pinned);
        store.save(&items);
    }
    let _ = app.emit("clip://updated", store.snapshot());
}

#[tauri::command]
pub fn clip_set_paused(store: State<'_, ClipStore>, paused: bool) {
    if let Ok(mut p) = store.paused.lock() {
        *p = paused;
    }
}
