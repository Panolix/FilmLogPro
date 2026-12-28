import { useCallback, useMemo, useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { BW_DEVELOPERS, stockById } from "../../stocks";
import { useT } from "../../i18n";
import { verdictText } from "../../statusLabels";
import { onActivate } from "../../utils/a11y";
import { buildCalibration, formatDelta, formatTime, isTimeAdjusted } from "../../utils/calibration";
import { confirmAction, notify } from "../../feedback";
import { localDateISO } from "../../utils/date";
import { parseOptionalNumber } from "../../utils/number";
import type { DevSession } from "../../types";

const VERDICTS = ["spot-on", "dense", "thin", "lab-ok"] as const;

const VERDICT_CLASS: Record<string, string> = {
  "spot-on": "res-good",
  dense: "res-warn",
  thin: "res-bad",
  "lab-ok": "res-flat",
};

function SessionFormModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const rolls = useStore((s) => s.rolls);
  const createSession = useStore((s) => s.createSession);

  const candidates = (rolls ?? []).filter((r) => r.status === "shot");
  const [kind, setKind] = useState<"self" | "lab">("self");
  const [date, setDate] = useState(localDateISO());
  const [developer, setDeveloper] = useState(BW_DEVELOPERS[0]);
  const [dilution, setDilution] = useState("");
  const [tempC, setTempC] = useState("20");
  const [time, setTime] = useState("");
  const [stockTime, setStockTime] = useState("");
  const [agitation, setAgitation] = useState("");
  const [labName, setLabName] = useState("");
  const [labCost, setLabCost] = useState("");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const pickedIds = Object.keys(picked);

  const toggleRoll = (id: string) => {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = kind === "lab" ? "lab-ok" : "spot-on";
      return next;
    });
  };

  const selectKind = (nextKind: "self" | "lab") => {
    setKind(nextKind);
    const fromDefault = nextKind === "lab" ? "spot-on" : "lab-ok";
    const toDefault = nextKind === "lab" ? "lab-ok" : "spot-on";
    setPicked((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, verdict]) => [
          id,
          verdict === fromDefault ? toDefault : verdict,
        ])
      )
    );
  };

  const submit = async () => {
    if (pickedIds.length === 0) return;
    const parsedTemp = parseOptionalNumber(tempC, { min: -50 });
    const parsedCost = parseOptionalNumber(labCost, { min: 0 });
    if (!parsedTemp.ok || !parsedCost.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    if (kind === "self" && !developer.trim()) {
      notify(t("Enter a developer name."), "danger");
      return;
    }
    setSaving(true);
    try {
      await createSession({
        date,
        kind,
        developer: kind === "lab" ? (labName.trim() || "Lab") : developer.trim(),
        dilution: dilution.trim() || undefined,
        tempC: kind === "self" ? parsedTemp.value : undefined,
        time: time.trim() || undefined,
        stockTime: stockTime.trim() || undefined,
        agitation: agitation.trim() || undefined,
        notes: notes.trim() || undefined,
        labName: kind === "lab" ? labName.trim() || undefined : undefined,
        cost: kind === "lab" ? parsedCost.value : undefined,
        rolls: pickedIds.map((id) => ({ rollId: id, verdict: picked[id] })),
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed to save session")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Log development session")} onClose={onClose}>
      <div className="seg" style={{ marginBottom: 14 }}>
        <button type="button" className={kind === "self" ? "on" : ""} onClick={() => selectKind("self")} aria-pressed={kind === "self"}>{t("Self-developed")}</button>
        <button type="button" className={kind === "lab" ? "on" : ""} onClick={() => selectKind("lab")} aria-pressed={kind === "lab"}>{t("Lab")}</button>
      </div>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Date")}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {kind === "self" ? (
          <>
            <label className="form-field">
              <span>{t("Developer")}</span>
              <input list="dev-list-session" value={developer} onChange={(e) => setDeveloper(e.target.value)} />
              <datalist id="dev-list-session">
                {BW_DEVELOPERS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label className="form-field">
              <span>{t("Dilution")}</span>
              <input value={dilution} onChange={(e) => setDilution(e.target.value)} placeholder="1+1" />
            </label>
            <label className="form-field">
              <span>{t("Temperature °C")}</span>
              <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("My time (mm:ss)")}</span>
              <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="9:30" />
            </label>
            <label className="form-field">
              <span>{t("Stock time (mm:ss)")}</span>
              <input value={stockTime} onChange={(e) => setStockTime(e.target.value)} placeholder="9:30" />
            </label>
            <label className="form-field">
              <span>{t("Agitation")}</span>
              <input value={agitation} onChange={(e) => setAgitation(e.target.value)} placeholder={t("4 inversions/min")} />
            </label>
          </>
        ) : (
          <>
            <label className="form-field">
              <span>{t("Lab name")}</span>
              <input value={labName} onChange={(e) => setLabName(e.target.value)} placeholder={t("e.g. Foto Müller")} />
            </label>
            <label className="form-field">
              <span>{t("Lab cost per roll (€, optional)")}</span>
              <input type="number" min="0" step="0.01" value={labCost} onChange={(e) => setLabCost(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Notes")}</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Drop-off, lab, turnaround")} />
            </label>
          </>
        )}
        {kind === "self" && (
          <label className="form-field span-2">
            <span>{t("Notes (optional)")}</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        )}
      </div>

      <div className="section-head" style={{ marginTop: 16 }}>
        <h2>{t("Pick rolls")} ({pickedIds.length} {t("selected")})</h2>
      </div>
      {candidates.length === 0 ? (
        <div className="empty-state panel">{t('No rolls waiting for development (status "Shot").')}</div>
      ) : (
        <div className="session-rolls">
          {candidates.map((roll) => (
            <div
              key={roll.id}
              className={`session-roll${picked[roll.id] ? " on" : ""}`}
              onClick={() => toggleRoll(roll.id)}
              role="button"
              tabIndex={0}
              aria-pressed={Boolean(picked[roll.id])}
              onKeyDown={onActivate(() => toggleRoll(roll.id))}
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
                    <option key={v} value={v}>{verdictText(v)}</option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button
          className="btn primary"
          onClick={() => void submit()}
          disabled={saving || pickedIds.length === 0}
        >
          {/* Invisible widest label keeps Cancel in place as the roll count changes. */}
          <span className="grid justify-items-center tabular-nums">
            <span className="invisible col-start-1 row-start-1" aria-hidden="true">
              {`${t("Log session")} (99 ${t("rolls")})`}
            </span>
            <span className="col-start-1 row-start-1">
              {saving ? t("Saving…") : `${t("Log session")} (${pickedIds.length} ${pickedIds.length === 1 ? t("roll") : t("rolls")})`}
            </span>
          </span>
        </button>
      </div>
    </Modal>
  );
}

function SessionEditModal({ session, onClose }: { session: DevSession; onClose: () => void }) {
  const t = useT();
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
  const [labCost, setLabCost] = useState(() => {
    if (session.cost != null) return String(session.cost);
    const fromRoll = session.rolls
      .map((id) => (rolls ?? []).find((r) => r.id === id)?.lab?.cost)
      .find((cost) => cost != null);
    return fromRoll != null ? String(fromRoll) : "";
  });
  const [verdicts, setVerdicts] = useState<Record<string, string>>(
    Object.fromEntries(session.results.map((r) => [r.rollId, r.verdict]))
  );
  const [rollIds, setRollIds] = useState<string[]>(session.rolls);
  const [saving, setSaving] = useState(false);
  const fallbackVerdict = session.kind === "lab" ? "lab-ok" : "spot-on";

  // Offer rolls already in the session plus any roll waiting for development.
  const candidates = useMemo(
    () => (rolls ?? []).filter((r) => rollIds.includes(r.id) || r.status === "shot"),
    [rolls, rollIds]
  );

  const toggleRoll = (id: string) => {
    const picked = rollIds.includes(id);
    setRollIds((prev) => (picked ? prev.filter((rollId) => rollId !== id) : [...prev, id]));
    setVerdicts((prev) => {
      if (picked) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: prev[id] ?? fallbackVerdict };
    });
  };

  const submit = async () => {
    if (rollIds.length === 0) return;
    const parsedTemp = parseOptionalNumber(tempC, { min: -50 });
    const parsedCost = parseOptionalNumber(labCost, { min: 0 });
    if (!parsedTemp.ok || !parsedCost.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    if (!developer.trim()) {
      notify(
        session.kind === "lab" ? t("Enter a lab name.") : t("Enter a developer name."),
        "danger"
      );
      return;
    }
    setSaving(true);
    try {
      await updateSession(session.id, {
        date,
        developer: session.kind === "lab" ? (developer.trim() || "Lab") : developer.trim(),
        dilution: dilution.trim() || undefined,
        tempC: parsedTemp.value,
        time: time.trim() || undefined,
        stockTime: stockTime.trim() || undefined,
        agitation: agitation.trim() || undefined,
        notes: notes.trim() || undefined,
        cost: session.kind === "lab" ? parsedCost.value : undefined,
        rolls: rollIds,
        results: rollIds.map((rollId) => ({
          rollId,
          verdict: verdicts[rollId] ?? fallbackVerdict,
        })),
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed to save session")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Edit development session")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Date")}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {session.kind === "self" ? (
          <>
            <label className="form-field">
              <span>{t("Developer")}</span>
              <input list="dev-list-edit" value={developer} onChange={(e) => setDeveloper(e.target.value)} />
              <datalist id="dev-list-edit">
                {BW_DEVELOPERS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label className="form-field">
              <span>{t("Dilution")}</span>
              <input value={dilution} onChange={(e) => setDilution(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Temperature °C")}</span>
              <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("My time (mm:ss)")}</span>
              <input value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Stock time (mm:ss)")}</span>
              <input value={stockTime} onChange={(e) => setStockTime(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Agitation")}</span>
              <input value={agitation} onChange={(e) => setAgitation(e.target.value)} />
            </label>
            <label className="form-field span-2">
              <span>{t("Notes")}</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <label className="form-field">
              <span>{t("Lab name")}</span>
              <input value={developer} onChange={(e) => setDeveloper(e.target.value)} placeholder={t("e.g. Foto Müller")} />
            </label>
            <label className="form-field">
              <span>{t("Lab cost per roll (€, optional)")}</span>
              <input type="number" min="0" step="0.01" value={labCost} onChange={(e) => setLabCost(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Notes")}</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </>
        )}
      </div>

      <div className="section-head" style={{ marginTop: 16 }}>
        <h2>{t("Pick rolls")} ({rollIds.length} {t("selected")})</h2>
      </div>
      {candidates.length === 0 ? (
        <div className="empty-state panel">{t('No rolls waiting for development (status "Shot").')}</div>
      ) : (
        <div className="session-rolls">
          {candidates.map((roll) => {
            const picked = rollIds.includes(roll.id);
            return (
              <div
                key={roll.id}
                className={`session-roll${picked ? " on" : ""}`}
                onClick={() => toggleRoll(roll.id)}
                role="button"
                tabIndex={0}
                aria-pressed={picked}
                onKeyDown={onActivate(() => toggleRoll(roll.id))}
              >
                <span className="film-chip">
                  <i style={{ background: stockById(roll.stockRef).color }} />
                  #{String(roll.number).padStart(3, "0")} {stockById(roll.stockRef).name} @ {roll.ei}
                </span>
                {picked && (
                  <select
                    value={verdicts[roll.id] ?? fallbackVerdict}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setVerdicts((prev) => ({ ...prev, [roll.id]: e.target.value }))
                    }
                  >
                    {VERDICTS.map((v) => (
                      <option key={v} value={v}>{verdictText(v)}</option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving || rollIds.length === 0}>
          {saving ? t("Saving…") : t("Save changes")}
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

  const rollStock = useCallback(
    (id: string): string => {
      const roll = (rolls ?? []).find((r) => r.id === id);
      return roll ? stockById(roll.stockRef).name : t("Unknown film");
    },
    [rolls, t]
  );

  const calibration = useMemo(
    () => buildCalibration(sessions ?? [], rollStock),
    [sessions, rollStock]
  );

  const selfRolls = (sessions ?? []).reduce((n, s) => (s.kind === "self" ? n + s.rolls.length : n), 0);
  const labRolls = (sessions ?? []).reduce((n, s) => (s.kind === "lab" ? n + s.rolls.length : n), 0);
  const adjusted = calibration.filter(isTimeAdjusted).length;

  const rollLabel = (id: string): string => {
    const roll = (rolls ?? []).find((r) => r.id === id);
    return roll ? `#${String(roll.number).padStart(3, "0")}` : `${t("deleted roll")} ${id.slice(0, 4)}`;
  };

  return (
    <>
      <div className="darkroom-section-actions">
        <button className="btn primary" onClick={() => setShowNew(true)}>{t("+ New session")}</button>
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
          <div className="note">{t("my time differs from stock by > 5%")}</div>
        </div>
      </div>

      <section>
        <div className="section-head"><h2>{t("Your adjusted times — calibration")}</h2></div>
        {calibration.length === 0 ? (
          <div className="panel empty-state">
            {t("Log sessions with a stock time and your time — calibration builds itself from your verdicts.")}
          </div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
                <tr><th>{t("Film · Developer")}</th><th>{t("Stock time")}</th><th>{t("My time")}</th><th>Δ</th><th>{t("Sessions")}</th><th>{t("Latest result")}</th></tr>
              </thead>
              <tbody>
                {calibration.map((row) => {
                  const delta = formatDelta(row);
                  const stockStr = formatTime(row.stockTime);
                  const myStr = formatTime(row.myTime);
                  return (
                    <tr key={row.key}>
                      <td><b>{row.stockName}</b> · {row.developer}</td>
                      <td>{stockStr}</td>
                      <td><b>{myStr}</b></td>
                      <td>{delta}</td>
                      <td>{row.sessions}</td>
                      <td><span className={`res ${VERDICT_CLASS[row.latestVerdict] ?? "res-flat"}`}>{verdictText(row.latestVerdict)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="strip-note" style={{ marginTop: 8 }}>
          {t("Suggestions come from your own result ratings — enter the stock time from whichever chart you follow. Adjustments are never applied automatically.")}
        </div>
      </section>

      <section>
        <div className="section-head"><h2>{t("Sessions")}</h2></div>
        {(sessions ?? []).length === 0 ? (
          <div className="panel empty-state">{t("No sessions logged yet.")}</div>
        ) : (
          <div className="row-list">
            {(sessions ?? []).map((session) => (
              <div className="row-item" key={session.id}>
                <div className="grow">
                  <div className="title">
                    {session.date} — {session.kind === "lab" ? `${t("Lab drop-off")}: ${session.developer}` : `${session.developer}${session.dilution ? ` · ${session.dilution}` : ""}${session.time ? ` · ${session.time}` : ""}`}
                  </div>
                  <div className="sub">
                    {session.rolls.map((id) => rollLabel(id)).join(", ")}
                    {session.notes ? ` · ${session.notes}` : ""}
                  </div>
                </div>
                {session.results.map((r) => (
                  <span key={r.rollId} className={`res ${VERDICT_CLASS[r.verdict] ?? "res-flat"}`}>{verdictText(r.verdict)}</span>
                ))}
                <button className="btn" onClick={() => setEditing(session)}>{t("Edit")}</button>
                <button
                  className="btn ghost"
                  onClick={async () => {
                    const ok = await confirmAction(t("Move this session to Trash?"), {
                      confirmLabel: t("Move to Trash"),
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await deleteSession(session.id);
                    } catch (error) {
                      notify(`${t("Failed")}: ${error}`, "danger");
                    }
                  }}
                >
                  {t("Delete")}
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
