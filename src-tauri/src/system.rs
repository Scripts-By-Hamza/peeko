//! Live system stats: CPU, memory, network, disk and battery.
//! A background thread samples every 2 seconds and emits `sys://stats` to all windows.

use serde::Serialize;
use std::{thread, time::Duration};
use sysinfo::{Disks, Networks, System};
use tauri::{AppHandle, Emitter};

const INTERVAL: Duration = Duration::from_secs(2);

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    /// 0..100
    pub percent: f32,
    /// Charger connected (AC power), even if not actively charging.
    pub plugged: bool,
    /// Battery is actively charging.
    pub charging: bool,
    pub full: bool,
    /// Charge / discharge rate in watts (absolute value), when the driver reports it.
    pub watts: Option<f32>,
    pub secs_to_full: Option<f32>,
    pub secs_to_empty: Option<f32>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    /// 0..100, all cores averaged
    pub cpu: f32,
    pub mem_used: u64,
    pub mem_total: u64,
    /// bytes per second
    pub net_down: u64,
    pub net_up: u64,
    /// system drive
    pub disk_used: u64,
    pub disk_total: u64,
    pub battery: Option<BatteryInfo>,
}

// ---- Windows power status (AC line + basic battery info) ----

#[repr(C)]
#[derive(Default)]
struct SystemPowerStatus {
    ac_line_status: u8,
    battery_flag: u8,
    battery_life_percent: u8,
    system_status_flag: u8,
    battery_life_time: u32,
    battery_full_life_time: u32,
}

#[cfg(windows)]
#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetSystemPowerStatus(status: *mut SystemPowerStatus) -> i32;
}

#[cfg(windows)]
fn power_status() -> Option<SystemPowerStatus> {
    let mut s = SystemPowerStatus::default();
    // SAFETY: plain Win32 call that fills a caller-owned struct.
    let ok = unsafe { GetSystemPowerStatus(&mut s) };
    if ok == 0 { None } else { Some(s) }
}

#[cfg(not(windows))]
fn power_status() -> Option<SystemPowerStatus> {
    None
}

struct BatteryReader {
    manager: Option<starship_battery::Manager>,
    batteries: Vec<starship_battery::Battery>,
}

impl BatteryReader {
    fn new() -> Self {
        let manager = starship_battery::Manager::new().ok();
        let batteries = manager
            .as_ref()
            .and_then(|m| m.batteries().ok())
            .map(|it| it.filter_map(Result::ok).collect())
            .unwrap_or_default();
        Self { manager, batteries }
    }

    fn read(&mut self) -> Option<BatteryInfo> {
        use starship_battery::State;
        use starship_battery::units::{power::watt, ratio::percent, time::second};

        let ps = power_status();
        // battery_flag 128 = "no system battery"
        let no_battery = ps.as_ref().map(|p| p.battery_flag == 128).unwrap_or(false);
        if no_battery && self.batteries.is_empty() {
            return None;
        }
        let plugged_ac = ps.as_ref().map(|p| p.ac_line_status == 1);

        if let (Some(manager), Some(bat)) = (self.manager.as_ref(), self.batteries.first_mut()) {
            let _ = manager.refresh(bat);
            let state = bat.state();
            let pct = bat.state_of_charge().get::<percent>();
            let charging = state == State::Charging;
            let full = state == State::Full || pct >= 99.5;
            let plugged = plugged_ac.unwrap_or(charging || state == State::Full);
            let w = bat.energy_rate().get::<watt>().abs();
            return Some(BatteryInfo {
                percent: pct.clamp(0.0, 100.0),
                plugged,
                charging,
                full,
                watts: if w > 0.05 { Some(w) } else { None },
                secs_to_full: if charging { bat.time_to_full().map(|t| t.get::<second>()) } else { None },
                secs_to_empty: if !plugged { bat.time_to_empty().map(|t| t.get::<second>()) } else { None },
            });
        }

        // Fallback: only the basic Win32 power status.
        let p = ps?;
        if p.battery_life_percent == 255 {
            return None;
        }
        let plugged = p.ac_line_status == 1;
        let charging = p.battery_flag & 8 != 0;
        Some(BatteryInfo {
            percent: p.battery_life_percent as f32,
            plugged,
            charging,
            full: p.battery_life_percent >= 100,
            watts: None,
            secs_to_full: None,
            secs_to_empty: if !plugged && p.battery_life_time != u32::MAX {
                Some(p.battery_life_time as f32)
            } else {
                None
            },
        })
    }
}

fn system_drive_usage(disks: &mut Disks) -> (u64, u64) {
    disks.refresh(true);
    let sys_drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into());
    for d in disks.list() {
        let mp = d.mount_point().to_string_lossy().to_uppercase();
        if mp.starts_with(&sys_drive.to_uppercase()) {
            return (d.total_space() - d.available_space(), d.total_space());
        }
    }
    (0, 0)
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut sys = System::new();
        let mut networks = Networks::new_with_refreshed_list();
        let mut disks = Disks::new_with_refreshed_list();
        let mut battery = BatteryReader::new();
        let mut tick: u64 = 0;
        let mut disk = (0u64, 0u64);

        // CPU usage needs two samples; prime it.
        sys.refresh_cpu_usage();
        thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);

        loop {
            sys.refresh_cpu_usage();
            sys.refresh_memory();
            networks.refresh(true);
            let (mut down, mut up) = (0u64, 0u64);
            for (_name, data) in &networks {
                down += data.received();
                up += data.transmitted();
            }
            // Disk changes slowly: every 30 s is enough.
            if tick % 15 == 0 {
                disk = system_drive_usage(&mut disks);
            }

            let stats = Stats {
                cpu: sys.global_cpu_usage(),
                mem_used: sys.used_memory(),
                mem_total: sys.total_memory(),
                net_down: down / INTERVAL.as_secs(),
                net_up: up / INTERVAL.as_secs(),
                disk_used: disk.0,
                disk_total: disk.1,
                battery: battery.read(),
            };
            let _ = app.emit("sys://stats", &stats);
            tick += 1;
            thread::sleep(INTERVAL);
        }
    });
}
