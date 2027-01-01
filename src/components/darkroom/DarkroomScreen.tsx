import { useRef, type KeyboardEvent } from "react";
import { useT } from "../../i18n";
import { useStore } from "../../store";
import DevLogScreen from "../devlog/DevLogScreen";
import ChemistryScreen from "../chemistry/ChemistryScreen";

type Tab = "sessions" | "chemistry" | "stock";

export default function DarkroomScreen() {
  const t = useT();
  const tab = useStore((s) => s.darkroomTab);
  const setTab = useStore((s) => s.setDarkroomTab);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "sessions", label: t("Sessions") },
    { id: "chemistry", label: t("Chemistry") },
    { id: "stock", label: t("Film stock") },
  ];

  const selectTab = (index: number) => {
    const next = tabs[index];
    if (!next) return;
    setTab(next.id);
    tabRefs.current[index]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let target: number | null = null;
    if (event.key === "ArrowRight") target = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") target = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") target = 0;
    if (event.key === "End") target = tabs.length - 1;
    if (target === null) return;
    event.preventDefault();
    selectTab(target);
  };

  return (
    <>
      <div className="topbar darkroom-topbar">
        <div>
          <h1>{t("Darkroom")}</h1>
          <div className="sub">{t("Development sessions, chemistry and film stock")}</div>
        </div>
        <div className="seg darkroom-tabs" role="tablist" aria-label={t("Darkroom")}>
          {tabs.map((item, index) => (
            <button
              key={item.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`darkroom-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`darkroom-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              className={tab === item.id ? "on" : ""}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        role="tabpanel"
        id="darkroom-panel-sessions"
        aria-labelledby="darkroom-tab-sessions"
        hidden={tab !== "sessions"}
      >
        {tab === "sessions" && <DevLogScreen />}
      </div>
      <div
        role="tabpanel"
        id="darkroom-panel-chemistry"
        aria-labelledby="darkroom-tab-chemistry"
        hidden={tab !== "chemistry"}
      >
        {tab === "chemistry" && <ChemistryScreen embedded view="chemistry" />}
      </div>
      <div
        role="tabpanel"
        id="darkroom-panel-stock"
        aria-labelledby="darkroom-tab-stock"
        hidden={tab !== "stock"}
      >
        {tab === "stock" && <ChemistryScreen embedded view="stock" />}
      </div>
    </>
  );
}
