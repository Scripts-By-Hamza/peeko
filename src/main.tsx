import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./index.css";
import { isTauri } from "./lib/bridge";
import { SettingsProvider } from "./lib/settings";
import { ToastProvider } from "./lib/toast";
import { TimersProvider } from "./hooks/useTimers";
import Notch from "./components/Notch";
import StatsBar from "./components/StatsBar";
import SettingsWindow from "./components/SettingsWindow";
import ClockWidget from "./components/ClockWidget";

// Every window loads this page; the window label decides what to show.
// In a normal browser (UI preview) ?view=statsbar / ?view=settings / ?view=widget-demo&style=analog show those windows.
const query = new URLSearchParams(location.search);
const label = isTauri ? getCurrentWindow().label : query.get("view") ?? "main";
const widgetId = label.startsWith("widget-") ? label.slice(7) : null;
const demoWidget = isTauri
  ? undefined
  : { id: "demo", zone: query.get("zone") ?? "Asia/Dubai", style: query.get("style") === "analog" ? ("analog" as const) : ("digital" as const) };

if (!isTauri && label !== "settings") document.body.classList.add("preview");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SettingsProvider>
      {widgetId ? (
        <ClockWidget id={widgetId} demo={demoWidget} />
      ) : label === "statsbar" ? (
        <StatsBar />
      ) : label === "settings" ? (
        <SettingsWindow />
      ) : (
        <ToastProvider>
          <TimersProvider>
            <Notch />
          </TimersProvider>
        </ToastProvider>
      )}
    </SettingsProvider>
  </React.StrictMode>,
);
