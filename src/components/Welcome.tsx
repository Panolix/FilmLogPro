import { useStore } from "../store";

export default function Welcome() {
  const pickVault = useStore((s) => s.pickVault);
  const ready = useStore((s) => s.ready);

  return (
    <main className="welcome-screen">
      <div className="welcome-card">
        <div className="logo-mark welcome-logo">
          <span />
        </div>
        <h1>FilmLogPro</h1>
        <p className="welcome-sub">The logbook for your analog life — gear, rolls, frames, development.</p>
        <p className="welcome-text">
          Choose a <b>Vault</b> folder anywhere on your computer. FilmLogPro stores all rolls,
          dev sessions and inventories there as plain JSON files — no accounts, no cloud,
          fully portable and backup-friendly. Your scans stay where they are and are
          referenced in place.
        </p>
        <button className="btn primary welcome-btn" onClick={() => void pickVault()} disabled={!ready}>
          {ready ? "Choose Vault folder…" : "Starting…"}
        </button>
        <p className="welcome-hint">Tip: a dedicated folder like D:\FilmVault works best.</p>
      </div>
    </main>
  );
}
