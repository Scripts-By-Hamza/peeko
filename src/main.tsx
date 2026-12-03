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

// Both windows load this page; the window label decides what to show.
// In a normal browser (UI preview) ?view=statsbar / ?view=settings show those windows.
const label = isTauri
  ? getCurrentWindow().label
  : new URLSearchParams(location.search).get("view") ?? "main";

if (!isTauri && label !== "settings") document.body.classList.add("preview");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SettingsProvider>
      {label === "statsbar" ? (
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
