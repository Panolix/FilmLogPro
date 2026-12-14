import { useStore } from "../store";
import { useT } from "../i18n";

export default function Welcome() {
  const t = useT();
  const pickVault = useStore((s) => s.pickVault);
  const ready = useStore((s) => s.ready);
  const openError = useStore((s) => s.openError);

  return (
    <main className="welcome-screen">
      <div className="welcome-card">
        <div className="logo-mark welcome-logo">
          <img src="/icon.png" alt="" />
        </div>
        <h1>FilmLogPro</h1>
        <p className="welcome-sub">{t("The logbook for your analog life — gear, rolls, frames, development.")}</p>
        <p className="welcome-text">
          {t("Choose a Vault folder anywhere on your computer. FilmLogPro stores all rolls, dev sessions and inventories there as plain JSON files — no accounts, no cloud, fully portable and backup-friendly. Your scans stay where they are and are referenced in place.")}
        </p>
        {openError && (
          <p className="welcome-error">
            {t("The last vault could not be opened")}: {openError}
          </p>
        )}
        <button className="btn primary welcome-btn" onClick={() => void pickVault()} disabled={!ready}>
          {ready ? t("Choose Vault folder…") : t("Starting…")}
        </button>
        <p className="welcome-hint">{t("Tip: a dedicated folder like Documents/FilmVault works best.")}</p>
      </div>
    </main>
  );
}
