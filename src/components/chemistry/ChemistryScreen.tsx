import { useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { STOCKS, stockLabel } from "../../stocks";
import { useT, pluralText } from "../../i18n";
import { capacityText, chemistryKindText, storageText } from "../../statusLabels";
import { onActivate } from "../../utils/a11y";
import { capacityLevel } from "../../utils/chemistry";
import { localDateISO } from "../../utils/date";
import { parseOptionalNumber } from "../../utils/number";
import { confirmAction, notify } from "../../feedback";
import type { ChemistryData, ChemistryItem, ChemistryKind } from "../../types";

const KINDS: ChemistryKind[] = ["bw-dev", "color-kit", "fixer", "wetting", "stop", "other"];

function capacityStatus(item: ChemistryItem): { label: string; cls: string } | null {
  const level = capacityLevel(item.capacityRolls, item.usedRolls);
  if (!level) return null;
  if (level === "exhausted") return { label: capacityText("exhausted"), cls: "res-bad" };
  if (level === "watch") return { label: capacityText("watch"), cls: "res-warn" };
  return { label: capacityText("active"), cls: "res-good" };
}

function AddChemistryModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const addChemistryItem = useStore((s) => s.addChemistryItem);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ChemistryKind>("bw-dev");
  const [mixedDate, setMixedDate] = useState(localDateISO());
  const [dilution, setDilution] = useState("");
  const [capacity, setCapacity] = useState("");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) return;
    const parsedCapacity = parseOptionalNumber(capacity, { min: 0 });
    const parsedPrice = parseOptionalNumber(price, { min: 0 });
    if (!parsedCapacity.ok || !parsedPrice.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    setSaving(true);
    try {
      await addChemistryItem({
        name: name.trim(),
        kind,
        mixedDate,
        dilution: dilution.trim() || undefined,
        capacityRolls: parsedCapacity.value,
        pricePerRoll: parsedPrice.value,
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Add chemistry")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field span-2">
          <span>{t("Name (must match the developer in Sessions for auto-counting)")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder={t("e.g. D-76 1+1")} />
        </label>
        <label className="form-field">
          <span>{t("Type")}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as ChemistryKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{chemistryKindText(k)}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Mixed / opened")}</span>
          <input type="date" value={mixedDate} onChange={(e) => setMixedDate(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Dilution")}</span>
          <input value={dilution} onChange={(e) => setDilution(e.target.value)} placeholder="1+1" />
        </label>
        <label className="form-field">
          <span>{t("Capacity (rolls)")}</span>
          <input type="number" min="0" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Cost per roll (€, optional)")}</span>
          <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving || !name.trim()}>
          {saving ? t("Saving…") : t("Add")}
        </button>
      </div>
    </Modal>
  );
}

function AddStockModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const addFilmStockEntry = useStore((s) => s.addFilmStockEntry);
  const chemistry = useStore((s) => s.chemistry);
  const [stockRef, setStockRef] = useState(STOCKS[0].id);
  const [rollsLeft, setRollsLeft] = useState("1");
  const [expiry, setExpiry] = useState("");
  const [storage, setStorage] = useState<"freezer" | "fridge" | "shelf">("fridge");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const parsedRolls = parseOptionalNumber(rollsLeft, { min: 0, integer: true });
    const parsedPrice = parseOptionalNumber(price, { min: 0 });
    if (!parsedRolls.ok || !parsedPrice.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    if (chemistry?.filmStock.some((entry) => entry.stockRef === stockRef)) {
      notify(t("Already in stock — edit the existing entry instead."), "danger");
      return;
    }
    setSaving(true);
    try {
      await addFilmStockEntry({
        stockRef,
        rollsLeft: parsedRolls.value ?? 0,
        expiry: expiry || undefined,
        storage,
        pricePerRoll: parsedPrice.value,
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Add film to stock")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field span-2">
          <span>{t("Film stock")}</span>
          <select value={stockRef} onChange={(e) => setStockRef(e.target.value)}>
            {STOCKS.map((s) => (
              <option key={s.id} value={s.id}>{stockLabel(s.id)}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Rolls left")}</span>
          <input type="number" value={rollsLeft} onChange={(e) => setRollsLeft(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Expiry")}</span>
          <input value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder="04/2028" />
        </label>
        <label className="form-field">
          <span>{t("Storage")}</span>
          <select value={storage} onChange={(e) => setStorage(e.target.value as "freezer" | "fridge" | "shelf")}>
            <option value="freezer">{storageText("freezer")}</option>
            <option value="fridge">{storageText("fridge")}</option>
            <option value="shelf">{storageText("shelf")}</option>
          </select>
        </label>
        <label className="form-field">
          <span>{t("Price per roll (€, optional)")}</span>
          <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : t("Add")}
        </button>
      </div>
    </Modal>
  );
}

function EditChemistryModal({ item, onClose }: { item: ChemistryItem; onClose: () => void }) {
  const t = useT();
  const updateChemistryItem = useStore((s) => s.updateChemistryItem);
  const [name, setName] = useState(item.name);
  const [kind, setKind] = useState<ChemistryKind>(item.kind);
  const [mixedDate, setMixedDate] = useState(item.mixedDate ?? "");
  const [dilution, setDilution] = useState(item.dilution ?? "");
  const [capacity, setCapacity] = useState(item.capacityRolls != null ? String(item.capacityRolls) : "");
  const [price, setPrice] = useState(item.pricePerRoll != null ? String(item.pricePerRoll) : "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) return;
    const parsedCapacity = parseOptionalNumber(capacity, { min: 0 });
    const parsedPrice = parseOptionalNumber(price, { min: 0 });
    if (!parsedCapacity.ok || !parsedPrice.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    setSaving(true);
    try {
      await updateChemistryItem(item.id, {
        name: name.trim(),
        kind,
        mixedDate: mixedDate || undefined,
        dilution: dilution.trim() || undefined,
        capacityRolls: parsedCapacity.value,
        pricePerRoll: parsedPrice.value,
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Edit chemistry")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field span-2">
          <span>{t("Name (must match the developer in Sessions for auto-counting)")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Type")}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as ChemistryKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{chemistryKindText(k)}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Mixed / opened")}</span>
          <input type="date" value={mixedDate} onChange={(e) => setMixedDate(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Dilution")}</span>
          <input value={dilution} onChange={(e) => setDilution(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Capacity (rolls)")}</span>
          <input type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Cost per roll (€, optional)")}</span>
          <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <p className="import-note" style={{ marginTop: 12 }}>
        {t("Renaming does not update existing sessions; usage counting matches by name.")}
      </p>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving || !name.trim()}>
          {saving ? t("Saving…") : t("Save changes")}
        </button>
      </div>
    </Modal>
  );
}

function EditStockModal({
  entry,
  onClose,
}: {
  entry: { stockRef: string; rollsLeft: number; expiry?: string; storage: "freezer" | "fridge" | "shelf"; pricePerRoll?: number };
  onClose: () => void;
}) {
  const updateFilmStockEntry = useStore((s) => s.updateFilmStockEntry);
  const t = useT();
  const [rollsLeft, setRollsLeft] = useState(String(entry.rollsLeft));
  const [expiry, setExpiry] = useState(entry.expiry ?? "");
  const [storage, setStorage] = useState<"freezer" | "fridge" | "shelf">(entry.storage);
  const [price, setPrice] = useState(entry.pricePerRoll != null ? String(entry.pricePerRoll) : "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const parsedRolls = parseOptionalNumber(rollsLeft, { min: 0, integer: true });
    const parsedPrice = parseOptionalNumber(price, { min: 0 });
    if (!parsedRolls.ok || !parsedPrice.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    setSaving(true);
    try {
      await updateFilmStockEntry(entry.stockRef, {
        rollsLeft: parsedRolls.value ?? 0,
        expiry: expiry || undefined,
        storage,
        pricePerRoll: parsedPrice.value,
      });
      onClose();
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`${t("Edit stock")} — ${stockLabel(entry.stockRef)}`} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Rolls left")}</span>
          <input type="number" min="0" step="1" value={rollsLeft} onChange={(e) => setRollsLeft(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Expiry")}</span>
          <input value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder="04/2028" />
        </label>
        <label className="form-field">
          <span>{t("Storage")}</span>
          <select value={storage} onChange={(e) => setStorage(e.target.value as "freezer" | "fridge" | "shelf")}>
            <option value="freezer">{storageText("freezer")}</option>
            <option value="fridge">{storageText("fridge")}</option>
            <option value="shelf">{storageText("shelf")}</option>
          </select>
        </label>
        <label className="form-field">
          <span>{t("Price per roll (€, optional)")}</span>
          <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : t("Save changes")}
        </button>
      </div>
    </Modal>
  );
}

export default function ChemistryScreen({
  embedded = false,
  view = "all",
}: {
  embedded?: boolean;
  view?: "all" | "chemistry" | "stock";
}) {
  const t = useT();
  const chemistry = useStore((s) => s.chemistry);
  const updateFilmStockEntry = useStore((s) => s.updateFilmStockEntry);
  const deleteFilmStockEntry = useStore((s) => s.deleteFilmStockEntry);
  const updateChemistryItem = useStore((s) => s.updateChemistryItem);
  const deleteChemistryItem = useStore((s) => s.deleteChemistryItem);
  const addShoppingItem = useStore((s) => s.addShoppingItem);
  const toggleShoppingItem = useStore((s) => s.toggleShoppingItem);
  const deleteShoppingItem = useStore((s) => s.deleteShoppingItem);

  const [showChem, setShowChem] = useState(false);
  const [showStock, setShowStock] = useState(false);
  const [editChem, setEditChem] = useState<ChemistryItem | null>(null);
  const [editStock, setEditStock] = useState<ChemistryData["filmStock"][number] | null>(null);
  const [shoppingInput, setShoppingInput] = useState("");

  const removeStock = async (entry: ChemistryData["filmStock"][number]) => {
    const ok = await confirmAction(
      `${t("Remove")} ${stockLabel(entry.stockRef)}? ${t("This also removes its price from cost estimates.")}`,
      { confirmLabel: t("Remove"), danger: true }
    );
    if (!ok) return;
    try {
      await deleteFilmStockEntry(entry.stockRef);
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    }
  };

  const removeChem = async (item: ChemistryItem) => {
    const ok = await confirmAction(`${t("Remove")} ${item.name}?`, {
      confirmLabel: t("Remove"),
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteChemistryItem(item.id);
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    }
  };

  if (!chemistry) {
    return embedded ? (
      <div className="panel empty-state">{t("Loading vault…")}</div>
    ) : (
      <div className="topbar"><div><h1>{t("Chemistry")}</h1><div className="sub">{t("Loading vault…")}</div></div></div>
    );
  }

  const rollsInStock = chemistry.filmStock.reduce((n, f) => n + f.rollsLeft, 0);
  const watchCount = chemistry.chemistry.filter((c) => {
    const cls = capacityStatus(c)?.cls;
    return cls === "res-warn" || cls === "res-bad";
  }).length;
  const reorderCount = chemistry.shoppingList.filter((s) => !s.done).length;

  return (
    <>
      {!embedded && (
        <div className="topbar">
          <div>
            <h1>{t("Chemistry")} &amp; {t("Film stock")}</h1>
            <div className="sub">{t("Freezer, fridge and the darkroom shelf")}</div>
          </div>
          <div className="actions">
            <button className="btn" onClick={() => setShowStock(true)}>{t("+ Add film stock")}</button>
            <button className="btn primary" onClick={() => setShowChem(true)}>{t("+ Add chemistry")}</button>
          </div>
        </div>
      )}

      {embedded && (
        <div className="darkroom-section-actions">
          {view !== "chemistry" && (
            <button className="btn" onClick={() => setShowStock(true)}>{t("+ Add film stock")}</button>
          )}
          {view !== "stock" && (
            <button className="btn primary" onClick={() => setShowChem(true)}>{t("+ Add chemistry")}</button>
          )}
        </div>
      )}

      <div className="stat-row">
        {view !== "chemistry" && (
          <>
            <div className="stat-card">
              <div className="label">{t("Film rolls in stock")}</div>
              <div className="value">{rollsInStock}</div>
            </div>
            <div className="stat-card">
              <div className="label">{t("Reorder pending")}</div>
              <div className="value">{reorderCount}</div>
              <div className="note">{t("items on the shopping list")}</div>
            </div>
          </>
        )}
        {view !== "stock" && (
          <>
            <div className="stat-card">
              <div className="label">{t("Chemistry items")}</div>
              <div className="value">{chemistry.chemistry.length}</div>
            </div>
            <div className="stat-card">
              <div className="label">{t("Near exhaustion")}</div>
              <div className="value">{watchCount}</div>
            </div>
          </>
        )}
      </div>

      {view !== "chemistry" && (
        <section>
          <div className="section-head"><h2>{t("Film stock")}</h2></div>
          {chemistry.filmStock.length === 0 ? (
            <div className="panel empty-state">{t("No film in the inventory yet.")}</div>
          ) : (
            <div className="table-card">
              <table>
                <thead>
                  <tr><th>{t("Stock")}</th><th>{t("Rolls left")}</th><th>{t("Expiry")}</th><th>{t("Storage")}</th><th>{t("Status")}</th><th></th></tr>
                </thead>
                <tbody>
                  {chemistry.filmStock.map((entry) => {
                    const status =
                      entry.rollsLeft === 0
                        ? { label: t("Out of stock"), cls: "res-bad" }
                        : entry.rollsLeft <= 2
                          ? { label: t("Low"), cls: "res-warn" }
                          : { label: t("OK"), cls: "res-good" };
                    return (
                      <tr key={entry.stockRef}>
                        <td><b>{stockLabel(entry.stockRef)}</b></td>
                        <td>
                          <span className="row-actions">
                            <button
                              className="btn"
                              onClick={() => void updateFilmStockEntry(entry.stockRef, { rollsLeft: Math.max(0, entry.rollsLeft - 1) })}
                            >
                              −
                            </button>
                            <span className="stepper-value">{entry.rollsLeft}</span>
                            <button
                              className="btn"
                              onClick={() => void updateFilmStockEntry(entry.stockRef, { rollsLeft: entry.rollsLeft + 1 })}
                            >
                              +
                            </button>
                          </span>
                        </td>
                        <td>{entry.expiry ?? "—"}</td>
                        <td>{storageText(entry.storage)}</td>
                        <td><span className={`res ${status.cls}`}>{status.label}</span></td>
                        <td>
                          <span className="row-actions">
                            <button className="btn" onClick={() => setEditStock(entry)}>{t("Edit")}</button>
                            <button className="btn ghost" onClick={() => void removeStock(entry)}>{t("Remove")}</button>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {view !== "stock" && (
      <section>
        <div className="section-head">
          <h2>{t("Chemistry")}</h2>
          <span className="more">{t("usage auto-counted from Sessions (by name match)")}</span>
        </div>
        {chemistry.chemistry.length === 0 ? (
          <div className="panel empty-state">{t("No chemistry tracked yet.")}</div>
        ) : (
          <div className="card-grid">
            {chemistry.chemistry.map((item) => {
              const status = capacityStatus(item);
              const hasCapacity =
                item.capacityRolls != null &&
                Number.isFinite(item.capacityRolls) &&
                item.capacityRolls > 0;
              const pct = hasCapacity
                ? Math.min(100, Math.round((item.usedRolls / item.capacityRolls!) * 100))
                : 0;
              return (
                <div className="card" key={item.id}>
                  <div className="card-top">
                    <div>
                      <h3>{item.name}</h3>
                      <div className="meta">
                        {chemistryKindText(item.kind)}
                        {item.mixedDate ? ` · ${t("mixed")} ${item.mixedDate}` : ""}
                        {item.dilution ? ` · ${item.dilution}` : ""}
                      </div>
                    </div>
                    {status && <span className={`res ${status.cls}`}>{status.label}</span>}
                  </div>
                  {hasCapacity ? (
                    <>
                      <div className="progress"><i style={{ width: `${pct}%` }} /></div>
                      <div className="progress-label">
                        <span>{item.usedRolls} {t("of")} ~{item.capacityRolls ?? 0} {pluralText(item.capacityRolls ?? 0, "roll", "rolls")}</span>
                        <span>{pct}%</span>
                      </div>
                    </>
                  ) : (
                    <div className="meta" style={{ marginTop: 8 }}>{item.usedRolls} {pluralText(item.usedRolls, "roll logged", "rolls logged")}</div>
                  )}
                  <div className="btn-row" style={{ marginTop: 12 }}>
                    <button className="btn" onClick={() => void updateChemistryItem(item.id, { usedRolls: Math.max(0, item.usedRolls - 1) })}>−1</button>
                    <button className="btn" onClick={() => void updateChemistryItem(item.id, { usedRolls: item.usedRolls + 1 })}>+1</button>
                    <button className="btn" onClick={() => setEditChem(item)}>{t("Edit")}</button>
                    <button className="btn ghost" onClick={() => void removeChem(item)}>{t("Remove")}</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {view !== "chemistry" && (
      <section>
        <div className="section-head"><h2>{t("Shopping list")}</h2></div>
        <div className="panel">
          <div className="shopping-row">
            <input
              className="input wide"
              value={shoppingInput}
              onChange={(e) => setShoppingInput(e.target.value)}
              placeholder={t("e.g. Portra 400 × 5")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && shoppingInput.trim()) {
                  void addShoppingItem(shoppingInput.trim());
                  setShoppingInput("");
                }
              }}
            />
            <button
              className="btn primary"
              onClick={() => {
                if (shoppingInput.trim()) {
                  void addShoppingItem(shoppingInput.trim());
                  setShoppingInput("");
                }
              }}
            >
              {t("Add")}
            </button>
          </div>
          {chemistry.shoppingList.length === 0 ? (
            <div className="meta" style={{ marginTop: 10 }}>{t("Nothing on the list.")}</div>
          ) : (
            <div className="row-list" style={{ marginTop: 12 }}>
              {chemistry.shoppingList.map((item) => (
                <div className="row-item" key={item.id}>
                  <span
                    className={`chip${item.done ? " on" : ""}`}
                    onClick={() => void toggleShoppingItem(item.id)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={item.done}
                    aria-label={t("Toggle shopping item")}
                    onKeyDown={onActivate(() => void toggleShoppingItem(item.id))}
                  >
                    {item.done ? "✓" : "○"}
                  </span>
                  <div className="grow">
                    <div className="title" style={{ textDecoration: item.done ? "line-through" : "none" }}>{item.text}</div>
                  </div>
                  <button className="btn ghost" onClick={() => void deleteShoppingItem(item.id)}>{t("Remove")}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}

      {showChem && <AddChemistryModal onClose={() => setShowChem(false)} />}
      {showStock && <AddStockModal onClose={() => setShowStock(false)} />}
      {editChem && <EditChemistryModal item={editChem} onClose={() => setEditChem(null)} />}
      {editStock && <EditStockModal entry={editStock} onClose={() => setEditStock(null)} />}
    </>
  );
}
