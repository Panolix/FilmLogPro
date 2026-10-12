import { useMemo, useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { BW_DEVELOPERS, stockById } from "../../stocks";
import { useT } from "../../i18n";
import type { DevSession } from "../../types";

const VERDICTS = ["spot-on", "dense", "thin", "lab-ok"] as const;

const VERDICT_CLASS: Record<string, string> = {
  "spot-on": "res-good",
  dense: "res-warn",
  thin: "res-bad",
  "lab-ok": "res-flat",
};

function parseTime(value?: string): number | null {
  if (!value) return null;
  const parts = value.split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

function SessionFormModal({ onClose }: { onClose: () => void }) {
  const rolls = useStore((s) => s.rolls);
  const createSession = useStore((s) => s.createSession);

  const candidates = (rolls ?? []).filter((r) => r.status === "shot");
  const [kind, setKind] = useState<"self" | "lab">("self");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [developer, setDeveloper] = useState(BW_DEVELOPERS[0]);
  const [dilution, setDilution] = useState("");
  const [tempC, setTempC] = useState("20");
  const [time, setTime] = useState("");
  const [stockTime, setStockTime] = useState("");
  const [agitation, setAgitation] = useState("");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const pickedIds = Object.keys(picked);

  const toggleRoll = (id: string) => {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = "spot-on";
      return next;
    });
  };

  const submit = async () => {
    if (pickedIds.length === 0) return;
    setSaving(true);
    try {
      await createSession({
        date,
        kind,
        developer: kind === "lab" ? "Lab" : developer.trim(),
        dilution: dilution.trim() || undefined,
        tempC: kind === "self" && tempC ? Number(tempC) : undefined,
        time: time.trim() || undefined,
        stockTime: stockTime.trim() || undefined,
        agitation: agitation.trim() || undefined,
        notes: notes.trim() || undefined,
        rolls: pickedIds.map((id) => ({ rollId: id, verdict: picked[id] })),
      });
      onClose();
    } catch (error) {
      window.alert(`Failed to save session: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Log development session" onClose={onClose}>
      <div className="seg" style={{ marginBottom: 14 }}>
        <span className={kind === "self" ? "on" : ""} onClick={() => setKind("self")}>Self-developed</span>
        <span className={kind === "lab" ? "on" : ""} onClick={() => setKind("lab")}>Lab</span>
      </div>
      <div className="form-grid">
        <label className="form-field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {kind === "self" ? (
          <>
            <label className="form-field">
              <span>Developer</span>
              <input list="dev-list-session" value={developer} onChange={(e) => setDeveloper(e.target.value)} />
              <datalist id="dev-list-session">
                {BW_DEVELOPERS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label className="form-field">
              <span>Dilution</span>
              <input value={dilution} onChange={(e) => setDilution(e.target.value)} placeholder="1+1" />
            </label>
            <label className="form-field">
              <span>Temperature °C</span>
              <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
            </label>
            <label className="form-field">
              <span>My time (mm:ss)</span>
              <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="9:30" />
            </label>
            <label className="form-field">
              <span>Stock time (mm:ss)</span>
              <input value={stockTime} onChange={(e) => setStockTime(e.target.value)} placeholder="9:30" />
            </label>
            <label className="form-field">
              <span>Agitation</span>
              <input value={agitation} onChange={(e) => setAgitation(e.target.value)} placeholder="4 inversions/min" />
            </label>
          </>
        ) : (
          <label className="form-field span-2">
            <span>Notes</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Drop-off, lab, turnaround" />
          </label>
        )}
        {kind === "self" && (
          <label className="form-field span-2">
            <span>Notes (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        )}
      </div>

      <div className="section-head" style={{ marginTop: 16 }}>
        <h2>Pick rolls ({pickedIds.length} selected)</h2>
      </div>
      {candidates.length === 0 ? (
        <div className="empty-state panel">No rolls waiting for development (status "Shot").</div>
      ) : (
        <div className="session-rolls">
          {candidates.map((roll) => (
            <div
              key={roll.id}
              className={`session-roll${picked[roll.id] ? " on" : ""}`}
              onClick={() => toggleRoll(roll.id)}
              role="button"
            >
              <span className="film-chip">
                <i style={{ background: stockById(roll.stockRef).color }} />
                #{String(roll.number).padStart(3, "0")} {stockById(roll.stockRef).name} @ {roll.ei}
              </span>
              {picked[roll.id] && (
                <select
                  value={picked[roll.id]}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setPicked((prev) => ({ ...prev, [roll.id]: e.target.value }))}
                >
                  {VERDICTS.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button
          className="btn primary"
          onClick={() => void submit()}
          disabled={saving || pickedIds.length === 0}
        >
          {saving ? "Saving…" : `Log session (${pickedIds.length} roll${pickedIds.length === 1 ? "" : "s"})`}
        </button>
      </div>
    </Modal>
  );
}

interface CalibrationRow {
  key: string;
  stockName: string;
  developer: string;
  stockTime: number | null;
  myTime: number | null;
  sessions: number;
  latestVerdict: string;
}

function buildCalibration(sessions: DevSession[], rollStock: (id: string) => string): CalibrationRow[] {
  const map = new Map<string, CalibrationRow>();
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  for (const session of ordered) {
    if (session.kind !== "self") continue;
    for (const result of session.results) {
      const stockName = rollStock(result.rollId);
      const key = `${stockName}::${session.developer}`;
      const row = map.get(key) ?? {
        key,
        stockName,
        developer: session.developer,
        stockTime: null,
        myTime: null,
        sessions: 0,
        latestVerdict: "spot-on",
      };
      row.sessions += 1;
      const stock = parseTime(session.stockTime);
      if (stock != null) row.stockTime = stock;
      const mine = parseTime(session.time);
      if (mine != null) row.myTime = mine;
      row.latestVerdict = result.verdict;
      map.set(key, row);
    }
  }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions);
}

function SessionEditModal({ session, onClose }: { session: DevSession; onClose: () => void }) {
  const rolls = useStore((s) => s.rolls);
  const updateSession = useStore((s) => s.updateSession);

  const [date, setDate] = useState(session.date);
  const [developer, setDeveloper] = useState(session.developer);
  const [dilution, setDilution] = useState(session.dilution ?? "");
  const [tempC, setTempC] = useState(session.tempC != null ? String(session.tempC) : "");
  const [time, setTime] = useState(session.time ?? "");
  const [stockTime, setStockTime] = useState(session.stockTime ?? "");
  const [agitation, setAgitation] = useState(session.agitation ?? "");
  const [notes, setNotes] = useState(session.notes ?? "");
  const [verdicts, setVerdicts] = useState<Record<string, string>>(
    Object.fromEntries(session.results.map((r) => [r.rollId, r.verdict]))
  );
  const [saving, setSaving] = useState(false);

  const rollLabel = (id: string): string => {
    const roll = (rolls ?? []).find((r) => r.id === id);
    return roll ? `#${String(roll.number).padStart(3, "0")} ${stockById(roll.stockRef).name}` : id.slice(0, 6);
  };

  const submit = async () => {
    setSaving(true);
    try {
      await updateSession(session.id, {
        date,
        developer: session.kind === "lab" ? "Lab" : developer.trim(),
        dilution: dilution.trim() || undefined,
        tempC: tempC ? Number(tempC) : undefined,
        time: time.trim() || undefined,
        stockTime: stockTime.trim() || undefined,
        agitation: agitation.trim() || undefined,
        notes: notes.trim() || undefined,
        results: session.rolls.map((rollId) => ({ rollId, verdict: verdicts[rollId] ?? "spot-on" })),
      });
      onClose();
    } catch (error) {
      window.alert(`Failed to save session: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Edit development session" onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {session.kind === "self" ? (
          <>
            <label className="form-field">
              <span>Developer</span>
              <input list="dev-list-edit" value={developer} onChange={(e) => setDeveloper(e.target.value)} />
              <datalist id="dev-list-edit">
                {BW_DEVELOPERS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label className="form-field">
              <span>Dilution</span>
              <input value={dilution} onChange={(e) => setDilution(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Temperature °C</span>
              <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
            </label>
            <label className="form-field">
              <span>My time (mm:ss)</span>
              <input value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Stock time (mm:ss)</span>
              <input value={stockTime} onChange={(e) => setStockTime(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Agitation</span>
              <input value={agitation} onChange={(e) => setAgitation(e.target.value)} />
            </label>
            <label className="form-field span-2">
              <span>Notes</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </>
        ) : (
          <label className="form-field span-2">
            <span>Notes</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        )}
      </div>

      <div className="section-head" style={{ marginTop: 16 }}>
        <h2>Verdicts</h2>
      </div>
      <div className="session-rolls">
        {session.rolls.map((rollId) => (
          <div className="session-roll on" key={rollId}>
            <span className="film-chip">{rollLabel(rollId)}</span>
            <select
              value={verdicts[rollId] ?? "spot-on"}
              onChange={(e) => setVerdicts((prev) => ({ ...prev, [rollId]: e.target.value }))}
            >
              {VERDICTS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </Modal>
  );
}

export default function DevLogScreen() {
  const t = useT();
  const sessions = useStore((s) => s.sessions);
  const rolls = useStore((s) => s.rolls);
  const deleteSession = useStore((s) => s.deleteSession);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<DevSession | null>(null);

  const rollStock = (id: string): string => {
    const roll = (rolls ?? []).find((r) => r.id === id);
    return roll ? stockById(roll.stockRef).name : "Unknown film";
  };

  const calibration = useMemo(
    () => buildCalibration(sessions ?? [], rollStock),
    [sessions, rolls]
  );

  const selfRolls = (sessions ?? []).reduce((n, s) => (s.kind === "self" ? n + s.rolls.length : n), 0);
  const labRolls = (sessions ?? []).reduce((n, s) => (s.kind === "lab" ? n + s.rolls.length : n), 0);
  const adjusted = calibration.filter(
    (c) => c.stockTime != null && c.myTime != null && Math.abs(c.myTime - c.stockTime) > 5
  ).length;

  const rollLabel = (id: string): string => {
    const roll = (rolls ?? []).find((r) => r.id === id);
    return roll ? `#${String(roll.number).padStart(3, "0")}` : id.slice(0, 6);
  };

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Dev log")}</h1>
          <div className="sub">
            {sessions?.length ?? 0} {t("Dev sessions")} · {selfRolls} {t("rolls self-developed")} · {labRolls} {t("at the lab")}
          </div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setShowNew(true)}>{t("+ New session")}</button>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card">
          <div className="label">{t("Sessions")}</div>
          <div className="value">{sessions?.length ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Self-developed rolls")}</div>
          <div className="value">{selfRolls}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Lab rolls")}</div>
          <div className="value">{labRolls}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Combos adjusted")}</div>
          <div className="value">{adjusted}</div>
          <div className="note">my time differs from stock by &gt; 5%</div>
        </div>
      </div>

      <section>
        <div className="section-head"><h2>{t("Your adjusted times — calibration")}</h2></div>
        {calibration.length === 0 ? (
          <div className="panel empty-state">
            Log sessions with a stock time and your time — calibration builds itself from your verdicts.
          </div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
                <tr><th>{t("Film · Developer")}</th><th>{t("Stock time")}</th><th>{t("My time")}</th><th>Δ</th><th>{t("Sessions")}</th><th>{t("Latest result")}</th></tr>
              </thead>
              <tbody>
                {calibration.map((row) => {
                  let delta = "±0";
                  if (row.stockTime != null && row.myTime != null && row.stockTime > 0) {
                    const pct = Math.round(((row.myTime - row.stockTime) / row.stockTime) * 100);
                    delta = pct === 0 ? "±0" : `${pct > 0 ? "+" : ""}${pct}%`;
                  }
                  const stockStr =
                    row.stockTime != null
                      ? `${Math.floor(row.stockTime / 60)}:${String(row.stockTime % 60).padStart(2, "0")}`
                      : "—";
                  const myStr =
                    row.myTime != null
                      ? `${Math.floor(row.myTime / 60)}:${String(row.myTime % 60).padStart(2, "0")}`
                      : "—";
                  return (
                    <tr key={row.key}>
                      <td><b>{row.stockName}</b> · {row.developer}</td>
                      <td>{stockStr}</td>
                      <td><b>{myStr}</b></td>
                      <td>{delta}</td>
                      <td>{row.sessions}</td>
                      <td><span className={`res ${VERDICT_CLASS[row.latestVerdict] ?? "res-flat"}`}>{row.latestVerdict}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="strip-note" style={{ marginTop: 8 }}>
          Suggestions come from your own result ratings — enter the stock time from whichever chart you follow. Adjustments are never applied automatically.
        </div>
      </section>

      <section>
        <div className="section-head"><h2>Sessions</h2></div>
        {(sessions ?? []).length === 0 ? (
          <div className="panel empty-state">{t("No sessions logged yet.")}</div>
        ) : (
          <div className="row-list">
            {(sessions ?? []).map((session) => (
              <div className="row-item" key={session.id}>
                <div className="grow">
                  <div className="title">
                    {session.date} — {session.kind === "lab" ? "Lab drop-off" : `${session.developer}${session.dilution ? ` · ${session.dilution}` : ""}${session.time ? ` · ${session.time}` : ""}`}
                  </div>
                  <div className="sub">
                    {session.rolls.map((id) => rollLabel(id)).join(", ")}
                    {session.notes ? ` · ${session.notes}` : ""}
                  </div>
                </div>
                {session.results.map((r) => (
                  <span key={r.rollId} className={`res ${VERDICT_CLASS[r.verdict] ?? "res-flat"}`}>{r.verdict}</span>
                ))}
                <button className="btn" onClick={() => setEditing(session)}>{t("Edit")}</button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    if (window.confirm("Move this session to Trash?")) void deleteSession(session.id);
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {showNew && <SessionFormModal onClose={() => setShowNew(false)} />}
      {editing && <SessionEditModal session={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
