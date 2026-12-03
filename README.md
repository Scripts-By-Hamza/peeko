<p align="center">
  <img src="branding/peeko-dark.png#gh-dark-mode-only" alt="PEEKO" width="260">
  <img src="branding/peeko-light.png#gh-light-mode-only" alt="PEEKO" width="260">
</p>

<p align="center"><b>A little notch that sits on top of your Windows screen.</b><br>
Rest your mouse on it (or click it) and it opens into a panel with your battery, system stats, clipboard, timers, weather, currency and a calculator.</p>

<p align="center">
  <a href="https://github.com/Scripts-By-Hamza/peeko/releases/latest"><img alt="Download" src="https://img.shields.io/github/v/release/Scripts-By-Hamza/peeko?label=Download&color=6A3BFF"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-5B8CFF">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-7B1FFF"></a>
</p>

<p align="center">
  <img src="docs/panel.jpg" alt="The PEEKO panel open" width="760">
</p>

---

## Install

### Option 1: download the installer (easiest)

1. Open the [**latest release**](https://github.com/Scripts-By-Hamza/peeko/releases/latest).
2. Download **`PEEKO_x.y.z_x64-setup.exe`**.
3. Double-click it and follow the steps. PEEKO starts and appears at the top-centre of your screen.

> **"Windows protected your PC"?** The app is not code-signed yet, so Windows SmartScreen may warn you.
> Click **More info**, then **Run anyway**.

### Option 2: one command in PowerShell

Open **PowerShell** (no admin needed) and paste:

```powershell
irm https://raw.githubusercontent.com/Scripts-By-Hamza/peeko/main/install.ps1 | iex
```

It downloads the newest installer from the releases page, installs it quietly and starts PEEKO. Run it again any time to update.

### Option 3: MSI (for IT / managed PCs)

Each release also has a `.msi` file for deployment tools.

### Update

Install the new version over the old one (Option 1 or 2). Your settings, timers, world clocks and clipboard history are kept.

### Uninstall

Right-click the PEEKO tray icon → **Quit PEEKO**, then go to **Settings → Apps → Installed apps → PEEKO → Uninstall**.

---

## How to use

| What | How |
|---|---|
| Open the notch | Rest the mouse on it (or click it, if you chose **Click** in Settings) |
| Close it | Move the mouse away, click somewhere else, or press `Esc` |
| Open / close with the keyboard | `Ctrl + Alt + N` |
| Clipboard history | `Ctrl + Alt + V` |
| Calculator | `Ctrl + Alt + C` |
| Hide / show the notch | `Ctrl + Alt + H` |
| Click something under the notch | Hold `Ctrl` and click |
| Settings | The gear icon in the panel, or the tray icon menu |

All shortcuts can be changed in **Settings → Keyboard shortcuts**.

## Features

- **Battery, live**: level, charging speed (W), time to full or empty, plug/unplug pop-ups, low and "charged" alerts (80% option to protect the battery).
- **CPU and memory**: rings on the closed notch, graphs on the Home tab, and an optional floating stats bar.
- **World clocks** on the Home tab, plus as many **timers** as you want and a stopwatch with laps. A running countdown shows on the closed notch.
- **Clipboard history**: text and images, search, pin, delete. Copies from password managers are never saved.
- **Currency converter**: 30+ currencies including PKR, cached for offline use.
- **Weather**: now, the next 12 hours and the next 5 days.
- **Mini calculator** that opens from any app.
- **Smart hide**: when a window is maximized, the notch shrinks to a thin line so browser tabs stay visible and clickable. Hover the line to bring it back. It hides fully in full screen (videos, games). You can also pick apps where it always shrinks, or hide it with `Ctrl + Alt + H`.
- **Desktop clock widgets**: up to 5 clocks for any city, analog (with this month's calendar) or digital, each with the city's date and temperature. They sit on your desktop behind your windows; drag them anywhere and PEEKO remembers the spot.

<p align="center">
  <img src="docs/widget-analog.jpg" alt="Analog clock widget with calendar and temperature" width="380">
  <img src="docs/widget-digital.jpg" alt="Digital clock widget with date and temperature" width="380">
</p>
- **Settings window**: open on hover or click, smart hide, clock widgets, start with Windows, dark / light theme, notch opacity, shortcuts, battery alert levels, and which tabs to show.

<p align="center">
  <img src="docs/settings.jpg" alt="PEEKO settings window" width="640">
</p>

## Privacy

Everything stays on your PC. No account, no tracking, no analytics.
The internet is only used for weather ([Open-Meteo](https://open-meteo.com)) and currency rates ([ExchangeRate-API](https://www.exchangerate-api.com)).

---

## Build it yourself

You need **Node 20+**, **Rust** (stable, MSVC) and the **Visual Studio C++ Build Tools**.

```powershell
git clone https://github.com/Scripts-By-Hamza/peeko.git
cd peeko
npm install
npm run tauri dev     # run the app with hot reload
npm run dev           # UI only, in a browser with fake data: http://localhost:1420 (?view=settings, ?view=statsbar)
npm run tauri build   # installers in src-tauri/target/release/bundle/
```

Built with [Tauri 2](https://tauri.app), React 19, TypeScript, Vite and Tailwind CSS.

### Project layout

| Path | What it does |
|---|---|
| `src-tauri/src/window.rs` | Notch window placement, click-through and hover detection, settings window |
| `src-tauri/src/system.rs` | CPU, RAM, network, disk and battery stats |
| `src-tauri/src/clipboard.rs` | Clipboard listener and history |
| `src-tauri/src/tray.rs` | Tray icon and menu |
| `src-tauri/src/hide.rs` | Smart hide: watches the window in front, lists open apps, Ctrl click-through |
| `src-tauri/src/widgets.rs` | Desktop clock widget windows |
| `src/components/Notch.tsx` | Notch states (closed, pop-up, open) and the panel |
| `src/components/SettingsWindow.tsx` | The settings window |
| `src/components/ClockWidget.tsx` | Desktop clock widgets (digital and analog) |
| `src/tabs/*` | Home, Clipboard, Timers, Currency, Weather, Calculator |

### Releasing a new version

1. Bump the version in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` and `src/lib/app.ts`.
2. Commit, then push a tag: `git tag v0.4.0` and `git push origin v0.4.0`.
3. GitHub Actions builds the installers and adds them to the release for that tag.

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/Scripts-By-Hamza/peeko/issues). Pull requests too: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Script By Hamza

<p align="center">Developed and built by <a href="https://github.com/Scripts-By-Hamza">Script By Hamza</a></p>
