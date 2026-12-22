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
import { repo, flushAllWrites } from "../../repo";
import { stockLabel } from "../../stocks";
import { accentText } from "../../statusLabels";
import { onActivate } from "../../utils/a11y";
import { localDateISO } from "../../utils/date";
import { confirmAction, notify } from "../../feedback";

function SegButton({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={on ? "on" : ""} onClick={onClick} aria-pressed={on}>
      {label}
    </button>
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
      notify(`${t("Switching vault failed")}: ${error}`, "danger");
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
      defaultPath: `filmlogpro-export-${localDateISO()}.json`,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return;
    setSaving(true);
    try {
      await flushAllWrites();
      await repo.exportBundle(path as string);
      notify(`${t("Exported to")} ${path}`, "success");
      onClose();
    } catch (error) {
      notify(`${t("Export failed")}: ${error}`, "danger");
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
  const autoBackup = useStore((s) => s.autoBackup);
  const setAutoBackup = useStore((s) => s.setAutoBackup);
  const backupDir = useStore((s) => s.backupDir);
  const setBackupDir = useStore((s) => s.setBackupDir);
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
      const external = backupDir ? `\n+ ${backupDir}` : "";
      notify(`${t("Backup written to")}:\n${path}${external}`, "success");
    } catch (error) {
      notify(`${t("Backup failed")}: ${error}`, "danger");
    } finally {
      setBusy(null);
    }
  };

  const chooseBackupDir = async () => {
    const selection = await openDialog({ directory: true, multiple: false });
    if (!selection) return;
    await setBackupDir(selection as string);
    notify(t("External backup folder set."), "success");
  };

  const clearBackupDir = async () => {
    await setBackupDir(null);
  };

  const revealVault = async () => {
    try {
      if (vaultInfo?.path) await revealItemInDir(vaultInfo.path);
    } catch (error) {
      notify(`${t("Could not reveal folder")}: ${error}`, "danger");
    }
  };

  const importBundleNow = async () => {
    const path = await openDialog({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return;
    const ok = await confirmAction(
      t("Restore this bundle? ALL current rolls, dev sessions, gear and chemistry in this vault will be REPLACED by the bundle contents. An automatic backup of the current state is taken first."),
      { confirmLabel: t("Import…"), danger: true }
    );
    if (!ok) return;
    try {
      // Flush/retry pending writes BEFORE replacing vault contents so stale
      // in-memory snapshots cannot land on top of the imported data.
      await flushAllWrites();
      const count = await repo.importBundle(path as string);
      await reloadData();
      notify(`${t("Bundle restored")} — ${count}.`, "success");
    } catch (error) {
      notify(`${t("Import failed")}: ${error}`, "danger");
    }
  };

  const csvCell = (value: string, index: number): string => {
    // Spreadsheet apps still evaluate formulas inside quoted cells. Prefix
    // user-authored text that could be interpreted as a formula.
    const numericColumn = index === 0 || index === 2 || index === 3 || index === 9 || index === 10;
    const numeric = numericColumn && /^-?\d+(\.\d+)?$/.test(value.trim());
    const cell = !numeric && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${cell.replace(/"/g, '""')}"`;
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
      return cells.map(csvCell).join(",");
    });
    const csv = [header, ...lines].join("\n");
    const path = await save({
      defaultPath: `filmlogpro-rolls-${localDateISO()}.csv`,
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (!path) return;
    setBusy("csv");
    try {
      await invoke("save_text_file", { path, contents: csv });
      notify(`${t("CSV exported to")}:\n${path}`, "success");
    } catch (error) {
      notify(`${t("Export failed")}: ${error}`, "danger");
    } finally {
      setBusy(null);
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
          <div className="panel" style={{ marginBottom: "var(--sp-4)" }}>
            <h2>{t("Vault")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Vault location")}</h4>
                <div className="desc">{vaultInfo?.path}</div>
                <div className="desc">
                  {(rolls ?? []).length} {t("rolls")} · {frames} {t("frames")} · {gear?.cameras.length ?? 0} {t("Cameras")} · {sessions?.length ?? 0} {t("Sessions")}
                </div>
              </div>
              <div className="control">
                <button className="btn" onClick={() => setSwitchOpen(true)}>{t("Switch vault…")}</button>
                <button className="btn" onClick={() => void revealVault()}>{t("Reveal")}</button>
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBottom: "var(--sp-4)" }}>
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
                    title={accentText(a.color)}
                    aria-label={accentText(a.color)}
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
                <div className="desc">{t("Switch between dark and light. The accent color carries through both.")}</div>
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
        </div>

        <div>
          <div className="panel" style={{ marginBottom: "var(--sp-4)" }}>
            <h2>{t("Backup")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Automatic backups")}</h4>
                <div className="desc">{t("Copies every vault JSON file into the .filmlogpro/backups folder — scans are never copied.")}</div>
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
            <div className="set-row">
              <div className="info">
                <h4>{t("External backup folder")}</h4>
                <div className="desc">{t("Also copies each backup to a folder outside the vault, e.g. an external drive or cloud-synced folder.")}</div>
                {backupDir && <div className="desc">{backupDir}</div>}
              </div>
              <div className="control">
                <button className="btn" onClick={() => void chooseBackupDir()}>
                  {backupDir ? t("Change folder…") : t("Choose folder…")}
                </button>
                {backupDir && (
                  <button className="btn ghost" onClick={() => void clearBackupDir()}>
                    {t("Clear")}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBottom: "var(--sp-4)" }}>
            <h2>{t("Data")}</h2>
            <div className="set-row">
              <div className="info">
                <h4>{t("Export")}</h4>
                <div className="desc">{t("Full JSON bundle or flat CSV of all rolls.")}</div>
              </div>
              <div className="control">
                <ExportJsonModalButton />
                <button className="btn" onClick={() => void exportCsv()} disabled={busy === "csv"}>
                  {busy === "csv" ? t("Exporting…") : t("Export CSV")}
                </button>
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
              <span className="k">{t("License")}</span><span>CC BY-NC-SA 4.0 · © 2025-2026 Panagiotis Smponias</span>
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
