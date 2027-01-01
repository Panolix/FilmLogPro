import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useStore } from "./store";
import { flushAllWrites } from "./repo";
import { useT, tGlobal } from "./i18n";
import Sidebar from "./components/Sidebar";
import CommandPalette from "./components/CommandPalette";
import Dashboard from "./components/screens/Dashboard";
import GearScreen from "./components/gear/GearScreen";
import RollsScreen from "./components/rolls/RollsScreen";
import RollDetailScreen from "./components/rolls/RollDetailScreen";
import DarkroomScreen from "./components/darkroom/DarkroomScreen";
import StatsScreen from "./components/stats/StatsScreen";
import SettingsScreen from "./components/settings/SettingsScreen";
import Welcome from "./components/Welcome";
import ErrorBoundary from "./components/ErrorBoundary";
import { ConfirmHost, Toaster } from "./components/Feedback";
import { confirmAction } from "./feedback";

let sharedFlush: Promise<void> | null = null;
let sharedQuitPrompt: Promise<boolean> | null = null;

// Single-flight helpers shared by the window-close and app-exit paths so both
// never run two flushes or two unsaved-changes prompts at once.
function flushBeforeLeaving(): Promise<void> {
  if (!sharedFlush) {
    sharedFlush = flushAllWrites().finally(() => {
      sharedFlush = null;
    });
  }
  return sharedFlush;
}

function confirmQuitOnce(): Promise<boolean> {
  if (!sharedQuitPrompt) {
    sharedQuitPrompt = confirmAction(
      `${tGlobal("Changes could not be saved to disk.")} ${tGlobal("Quit anyway and lose those changes?")}`,
      { confirmLabel: tGlobal("Quit anyway"), cancelLabel: tGlobal("Keep editing"), danger: true }
    ).finally(() => {
      sharedQuitPrompt = null;
    });
  }
  return sharedQuitPrompt;
}

export default function App() {
  const t = useT();
  const ready = useStore((s) => s.ready);
  const vaultPath = useStore((s) => s.vaultPath);
  const screen = useStore((s) => s.screen);
  const rolls = useStore((s) => s.rolls);
  const selectedRollId = useStore((s) => s.selectedRollId);
  const paletteOpen = useStore((s) => s.paletteOpen);
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);
  const bootstrap = useStore((s) => s.bootstrap);
  const loadIssues = useStore((s) => s.loadIssues);
  const writeError = useStore((s) => s.writeError);
  const dismissLoadIssues = useStore((s) => s.dismissLoadIssues);
  const retryWrites = useStore((s) => s.retryWrites);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void getCurrentWindow()
      .onCloseRequested(async (event) => {
        event.preventDefault();
        try {
          await flushBeforeLeaving();
        } catch {
          const quit = await confirmQuitOnce();
          if (!quit) return;
        }
        await getCurrentWindow().destroy().catch(() => undefined);
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void listen("filmlogpro://flush-before-exit", async () => {
      try {
        await flushBeforeLeaving();
      } catch {
        // Keep the app alive and let the user decide whether to discard the failed writes.
        await invoke("abort_exit").catch(() => undefined);
        const quit = await confirmQuitOnce();
        if (!quit) {
          await invoke("cancel_exit").catch(() => undefined);
          return;
        }
      }
      await invoke("finish_exit").catch(() => undefined);
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(!useStore.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setPaletteOpen]);

  if (!ready) {
    return (
      <main className="boot-screen" aria-busy="true">
        <div className="logo-mark boot-logo">
          <img src="/icon.png" alt="" />
        </div>
        <p>{t("Starting…")}</p>
      </main>
    );
  }

  if (!vaultPath) {
    return <Welcome />;
  }

  const selectedRoll = rolls?.find((r) => r.id === selectedRollId) ?? null;

  return (
    <ErrorBoundary key="app-shell">
      <Sidebar />
      <main className="main">
        {writeError && (
          <div className="app-banner app-banner-danger" role="alert">
            <div className="app-banner-text">
              <b>{t("Changes could not be saved to disk.")}</b>
              <span>{writeError}</span>
            </div>
            <button className="btn" onClick={() => void retryWrites()}>
              {t("Retry")}
            </button>
          </div>
        )}
        {loadIssues.length > 0 && (
          <div className="app-banner" role="status">
            <div className="app-banner-text">
              <b>{t("Some vault files could not be read and were moved to .filmlogpro/quarantine.")}</b>
              <span>{loadIssues.join(", ")}</span>
            </div>
            <button className="btn ghost" onClick={dismissLoadIssues}>
              {t("Dismiss")}
            </button>
          </div>
        )}
        <ErrorBoundary key={`${screen}:${selectedRollId ?? ""}`}>
          {screen === "dashboard" && <Dashboard />}
          {screen === "rolls" &&
            (selectedRoll ? <RollDetailScreen roll={selectedRoll} /> : <RollsScreen />)}
          {screen === "gear" && <GearScreen />}
          {screen === "stats" && <StatsScreen />}
          {screen === "darkroom" && <DarkroomScreen />}
          {screen === "settings" && <SettingsScreen />}
        </ErrorBoundary>
      </main>
      {paletteOpen && <CommandPalette />}
      <Toaster />
      <ConfirmHost />
    </ErrorBoundary>
  );
}
