import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { open as openDialog, save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import Modal from "../Modal";
import TrashModal from "./TrashModal";
import BackupsModal from "./BackupsModal";
import { ACCENTS, useStore } from "../../store";
import { useT } from "../../i18n";
import { repo } from "../../repo";
import { stockLabel } from "../../stocks";
import { onActivate } from "../../utils/a11y";

function SegButton({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <span
      className={on ? "on" : ""}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-pressed={on}
      onKeyDown={onActivate(onClick)}
    >
      {label}
    </span>
  );
}

function VaultSwitchModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const vaultRecents = useStore((s) => s.vaultRecents);
  const vaultPath = useStore((s) => s.vaultPath);
  const switchVault = useStore((s) => s.switchVault);
  const [busy, setBusy] = useState(false);

  const openVault = async (path: string) => {
    setBusy(true);
    try {
      await switchVault(path);
      onClose();
    } catch (error) {
      window.alert(`${t("Switching vault failed")}: ${error}`);
    } finally {
      setBusy(false);
    }
  };

  const chooseOther = async () => {
    const selection = await openDialog({ directory: true, multiple: false });
    if (!selection) return;
    await openVault(selection as string);
  };

  const others = vaultRecents.filter((p) => p !== vaultPath);

  return (
    <Modal title={t("Switch vault…")} onClose={onClose}>
      <p className="import-note">
        {t("Each vault is an independent logbook. The current vault stays untouched.")}
      </p>
      <div className="kv">
        <span className="k">{t("Current")}</span><span>{vaultPath}</span>
      </div>
      <div className="section-head" style={{ marginTop: 16 }}>
        <h2>{t("Recent vaults")}</h2>
      </div>
      {others.length === 0 ? (
        <div className="empty-state panel">{t("No other vaults opened yet.")}</div>
      ) : (
        <div className="row-list">
          {others.map((path) => (
            <div className="row-item" key={path}>
              <div className="grow">
                <div className="title">{path.split(/[\\/]/).filter(Boolean).pop()}</div>
                <div className="sub">{path}</div>
              </div>
              <button className="btn" onClick={() => void openVault(path)} disabled={busy}>{t("Open")}</button>
            </div>
          ))}
        </div>
      )}
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void chooseOther()} disabled={busy}>
          {t("Choose folder…")}
        </button>
      </div>
    </Modal>
  );
}

function ExportJsonModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const vaultInfo = useStore((s) => s.vaultInfo);
  const [saving, setSaving] = useState(false);

  const run = async () => {
    const path = await save({
      defaultPath: `filmlogpro-export-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return;
    setSaving(true);
    try {
      await repo.exportBundle(path as string);
      window.alert(`${t("Exported to")} ${path}`);
      onClose();
    } catch (error) {
      window.alert(`${t("Export failed")}: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Export everything (JSON)")} onClose={onClose}>
      <p className="import-note">
        {t("Bundles gear, chemistry, all rolls and all dev sessions into one JSON file. Referenced scans are not included.")}
      </p>
      <div className="kv">
        <span className="k">{t("Vault")}</span><span>{vaultInfo?.path}</span>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void run()} disabled={saving}>
          {saving ? t("Exporting…") : t("Choose location & export")}
        </button>
      </div>
    </Modal>
  );
}

export default function SettingsScreen() {
  const t = useT();
  const vaultInfo = useStore((s) => s.vaultInfo);
  const gear = useStore((s) => s.gear);
  const rolls = useStore((s) => s.rolls);
  const sessions = useStore((s) => s.sessions);
  const accent = useStore((s) => s.accent);
  const setAccent = useStore((s) => s.setAccent);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const density = useStore((s) => s.density);
  const setDensity = useStore((s) => s.setDensity);
  const autoBackup = useStore((s) => s.autoBackup);
  const setAutoBackup = useStore((s) => s.setAutoBackup);
  const importMode = useStore((s) => s.importMode);
  const setImportMode = useStore((s) => s.setImportMode);
  const lang = useStore((s) => s.lang);
  const setLang = useStore((s) => s.setLang);
  const backupVault = useStore((s) => s.backupVault);
  const reloadData = useStore((s) => s.reloadData);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion(null));
  }, []);

  const frames = (rolls ?? []).flatMap((r) => r.frames).length;

  const backupNow = async () => {
    setBusy("backup");
    try {
      const path = await backupVault();
      window.alert(`${t("Backup written to")}:\n${path}`);
    } catch (error) {
      window.alert(`${t("Backup failed")}: ${error}`);
    } finally {
      setBusy(null);
    }
  };

  const revealVault = async () => {
    try {
      if (vaultInfo?.path) await revealItemInDir(vaultInfo.path);
    } catch (error) {
      window.alert(`${t("Could not reveal folder")}: ${error}`);
    }
  };

  const importBundleNow = async () => {
    const path = await openDialog({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return;
    if (
      !window.confirm(
        t("Restore this bundle? ALL current rolls, dev sessions, gear and chemistry in this vault will be REPLACED by the bundle contents. An automatic backup of the current state is taken first.")
      )
    ) {
      return;
    }
    try {
      const count = await repo.importBundle(path as string);
      await reloadData();
      window.alert(`${t("Bundle restored")} — ${count}.`);
    } catch (error) {
      window.alert(`${t("Import failed")}: ${error}`);
    }
  };

  const exportCsv = async () => {
    const header = "roll,stock,ei,push,camera,status,loaded,finished,dev,frames,keepers,binder,page,location";
    const lines = (rolls ?? []).map((r) => {
      const camera = gear?.cameras.find((c) => c.id === r.cameraId)?.name ?? "";
      const dev = r.dev
        ? `${r.dev.developer}${r.dev.dilution ? ` ${r.dev.dilution}` : ""}${r.dev.time ? ` ${r.dev.time}` : ""}`
        : r.lab?.labName ?? "";
      const cells = [
        String(r.number).padStart(3, "0"),
        stockLabel(r.stockRef),
        String(r.ei),
        String(r.pushStops),
        camera,
        r.status,
        r.dateLoaded,
        r.dateFinished ?? "",
        dev,
        String(r.frames.length),
        String(r.frames.filter((f) => f.keeper).length),
        r.archive?.binder ?? "",
        r.archive?.page ?? "",
        r.location ?? "",
      ];
      return cells.map((c) => `"${c.replace(/"/g, '""')}"`).join(",");
    });
    const csv = [header, ...lines].join("\n");
    const path = await save({
      defaultPath: `filmlogpro-rolls-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (!path) return;
    try {
      await invoke("save_text_file", { path, contents: csv });
      window.alert(`${t("CSV exported to")}:\n${path}`);
    } catch (error) {
      window.alert(`${t("Export failed")}: ${error}`);
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Settings")}</h1>
          <div className="sub">FilmLogPro {appVersion ?? ""} · {t("all data stays in your vault")}</div>
        </div>
      </div>

      <div className="two-col">
        <div>
          <div className="panel" style={{ marginBottom: 14 }}>
            <h2>{t("Vault")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Vault location")}</h4>
                <div className="desc">{vaultInfo?.path}</div>
                <div className="desc">
                  {(rolls ?? []).length} {t("rolls")} · {frames} {t("frames")} · {gear?.cameras.length ?? 0} {t("Cameras")} · {sessions?.length ?? 0} {t("Dev sessions")}
                </div>
              </div>
              <div className="control">
                <button className="btn" onClick={() => setSwitchOpen(true)}>{t("Switch vault…")}</button>
                <button className="btn" onClick={() => void revealVault()}>{t("Reveal in Explorer")}</button>
              </div>
            </div>
            <div className="set-row">
              <div className="info">
                <h4>{t("Backup")}</h4>
                <div className="desc">{t("Copies every vault JSON file into .filmlogpro\\backups\\ — scans are never copied.")}</div>
              </div>
              <div className="control">
                <select
                  className="input"
                  value={autoBackup}
                  onChange={(e) => void setAutoBackup(e.target.value as "off" | "daily" | "weekly")}
                  title={t("Automatic backup on app start, when the last one is older than the interval")}
                >
                  <option value="off">{t("Auto: off")}</option>
                  <option value="daily">{t("Auto: daily")}</option>
                  <option value="weekly">{t("Auto: weekly")}</option>
                </select>
                <button className="btn" onClick={() => setBackupsOpen(true)}>{t("Backups…")}</button>
                <button className="btn primary" onClick={() => void backupNow()} disabled={busy === "backup"}>
                  {busy === "backup" ? t("Backing up…") : t("Back up now")}
                </button>
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 14 }}>
            <h2>{t("Appearance")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Accent color")}</h4>
                <div className="desc">{t("Highlights, active states, progress bars.")}</div>
              </div>
              <div className="control">
                {ACCENTS.map((a) => (
                  <span
                    key={a.color}
                    className={`swatch${accent === a.color ? " on" : ""}`}
                    style={{ background: a.color }}
                    title={t(a.name)}
                    aria-label={t(a.name)}
                    aria-pressed={accent === a.color}
                    onClick={() => void setAccent(a.color)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={onActivate(() => void setAccent(a.color))}
                  />
                ))}
              </div>
            </div>
            <div className="set-row">
              <div className="info">
                <h4>{t("Theme")}</h4>
                <div className="desc">{t("The filmstrip stays dark in light mode — like a contact sheet on paper.")}</div>
              </div>
              <div className="control">
                <div className="seg">
                  <SegButton on={theme === "dark"} label={t("Dark")} onClick={() => void setTheme("dark")} />
                  <SegButton on={theme === "light"} label={t("Light")} onClick={() => void setTheme("light")} />
                  <SegButton on={theme === "system"} label={t("System")} onClick={() => void setTheme("system")} />
                </div>
              </div>
            </div>
            <div className="set-row">
              <div className="info">
                <h4>{t("Density")}</h4>
                <div className="desc">{t("Compact tightens paddings to show more per screen.")}</div>
              </div>
              <div className="control">
                <div className="seg">
                  <SegButton on={density === "comfortable"} label={t("Comfortable")} onClick={() => void setDensity("comfortable")} />
                  <SegButton on={density === "compact"} label={t("Compact")} onClick={() => void setDensity("compact")} />
                </div>
              </div>
            </div>
            <div className="set-row">
              <div className="info">
                <h4>{t("Language")}</h4>
                <div className="desc">{t("Interface language — translations are embedded, nothing is fetched.")}</div>
              </div>
              <div className="control">
                <div className="seg">
                  <SegButton on={lang === "en"} label="English" onClick={() => void setLang("en")} />
                  <SegButton on={lang === "de"} label="Deutsch" onClick={() => void setLang("de")} />
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>{t("Scan import")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Import mode")}</h4>
                <div className="desc">{t("How scans on disk relate to your vault.")}</div>
              </div>
              <div className="control radio-col" style={{ minWidth: 260 }}>
                <div
                  className={`radio${importMode === "reference" ? " on" : ""}`}
                  onClick={() => void setImportMode("reference")}
                  role="button"
                  tabIndex={0}
                  aria-pressed={importMode === "reference"}
                  onKeyDown={onActivate(() => void setImportMode("reference"))}
                >
                  <i />
                  <div>
                    <div className="t">{t("Reference in place")}</div>
                    <div className="d">{t("Link to your existing scan folders — nothing is copied or moved. Light vault.")}</div>
                  </div>
                </div>
                <div
                  className={`radio${importMode === "copy" ? " on" : ""}`}
                  onClick={() => void setImportMode("copy")}
                  role="button"
                  tabIndex={0}
                  aria-pressed={importMode === "copy"}
                  onKeyDown={onActivate(() => void setImportMode("copy"))}
                >
                  <i />
                  <div>
                    <div className="t">{t("Copy into vault")}</div>
                    <div className="d">{t("Duplicates scans into Vault\\Scans\\roll-XXX\\ on import — self-contained vault, larger backups.")}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="panel" style={{ marginBottom: 14 }}>
            <h2>{t("Data")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Export")}</h4>
                <div className="desc">{t("Full JSON bundle or flat CSV of all rolls.")}</div>
              </div>
              <div className="control">
                <ExportJsonModalButton />
                <button className="btn" onClick={() => void exportCsv()}>{t("Export CSV")}</button>
                <button className="btn" onClick={() => void importBundleNow()}>{t("Import…")}</button>
              </div>
            </div>
            <div className="set-row">
              <div className="info">
                <h4>{t("Trash")}</h4>
                <div className="desc">{t("Deleted rolls and sessions are kept here until you restore or purge them.")}</div>
              </div>
              <div className="control">
                <button className="btn" onClick={() => setTrashOpen(true)}>{t("Browse Trash…")}</button>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>{t("About")}</h2>
            <div className="kv">
              <span className="k">{t("Version")}</span><span>{appVersion ?? "—"}</span>
              <span className="k">{t("License")}</span><span>CC BY-NC-SA 4.0 · © 2026 Panagiotis Smponias</span>
              <span className="k">{t("Data")}</span><span>{t("Local-first JSON vault — no accounts, no cloud")}</span>
            </div>
          </div>
        </div>
      </div>

      {trashOpen && <TrashModal onClose={() => setTrashOpen(false)} />}
      {backupsOpen && <BackupsModal onClose={() => setBackupsOpen(false)} />}
      {switchOpen && <VaultSwitchModal onClose={() => setSwitchOpen(false)} />}
    </>
  );
}

function ExportJsonModalButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>{t("Export JSON")}</button>
      {open && <ExportJsonModal onClose={() => setOpen(false)} />}
    </>
  );
}
