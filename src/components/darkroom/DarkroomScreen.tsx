import { useState } from "react";
import { useT } from "../../i18n";
import { onActivate } from "../../utils/a11y";
import DevLogScreen from "../devlog/DevLogScreen";
import ChemistryScreen from "../chemistry/ChemistryScreen";

type Tab = "sessions" | "chemistry" | "stock";

export default function DarkroomScreen() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("sessions");

  const tabs: { id: Tab; label: string }[] = [
    { id: "sessions", label: t("Sessions") },
    { id: "chemistry", label: t("Chemistry") },
    { id: "stock", label: t("Film stock") },
  ];

  return (
    <>
      <div className="topbar darkroom-topbar">
        <div>
          <h1>{t("Darkroom")}</h1>
          <div className="sub">{t("Development sessions, chemistry and film stock")}</div>
        </div>
        <div className="seg darkroom-tabs" role="tablist" aria-label={t("Darkroom")}>
          {tabs.map((item) => (
            <span
              key={item.id}
              className={tab === item.id ? "on" : ""}
              role="tab"
              aria-selected={tab === item.id}
              tabIndex={0}
              onClick={() => setTab(item.id)}
              onKeyDown={onActivate(() => setTab(item.id))}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {tab === "sessions" && <DevLogScreen embedded />}
      {tab === "chemistry" && <ChemistryScreen embedded view="chemistry" />}
      {tab === "stock" && <ChemistryScreen embedded view="stock" />}
    </>
  );
}
