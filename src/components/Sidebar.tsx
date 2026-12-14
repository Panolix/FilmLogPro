import type { ReactElement } from "react";
import type { Screen } from "../types";
import {
  IconDashboard,
  IconDevLog,
  IconGear,
  IconRolls,
  IconSettings,
  IconStats,
} from "./icons";
import { useStore } from "../store";
import { pluralText, useT } from "../i18n";

interface NavItem {
  id: Screen;
  label: string;
  icon: ReactElement;
  count?: number;
  countLabel?: string;
}

export default function Sidebar() {
  const t = useT();
  const screen = useStore((s) => s.screen);
  const setScreen = useStore((s) => s.setScreen);
  const closeRoll = useStore((s) => s.closeRoll);
  const vaultInfo = useStore((s) => s.vaultInfo);
  const gear = useStore((s) => s.gear);
  const rolls = useStore((s) => s.rolls);
  const sessions = useStore((s) => s.sessions);

  const rollCount = rolls?.length;
  const gearCount = gear ? gear.cameras.length + gear.lenses.length : undefined;
  const sessionCount = sessions?.length;

  const main: NavItem[] = [
    { id: "dashboard", label: t("Dashboard"), icon: <IconDashboard /> },
    {
      id: "rolls",
      label: t("Rolls"),
      icon: <IconRolls />,
      count: rollCount,
      countLabel:
        rollCount != null ? `${rollCount} ${pluralText(rollCount, "roll", "rolls")}` : undefined,
    },
    {
      id: "darkroom",
      label: t("Darkroom"),
      icon: <IconDevLog />,
      count: sessionCount,
      countLabel:
        sessionCount != null
          ? `${sessionCount} ${pluralText(sessionCount, "session", "sessions")}`
          : undefined,
    },
    {
      id: "gear",
      label: t("Gear"),
      icon: <IconGear />,
      count: gearCount,
      countLabel:
        gearCount != null
          ? `${gearCount} ${pluralText(gearCount, "gear item", "gear items")}`
          : undefined,
    },
    { id: "stats", label: t("Stats"), icon: <IconStats /> },
  ];

  const renderItems = (items: NavItem[]) =>
    items.map((item) => (
      <button
        key={item.id}
        className={`nav-link${screen === item.id ? " active" : ""}`}
        aria-current={screen === item.id ? "page" : undefined}
        title={item.countLabel}
        aria-label={item.countLabel ? `${item.label} — ${item.countLabel}` : undefined}
        onClick={() => {
          if (item.id === "rolls") closeRoll();
          setScreen(item.id);
        }}
      >
        {item.icon}
        <span>{item.label}</span>
        {item.count != null && (
          <span className="nav-count" aria-hidden="true">
            {item.count}
          </span>
        )}
      </button>
    ));

  return (
    <aside className="sidebar">
      <div className="logo">
        <div className="logo-mark">
          <img src="/icon.png" alt="" />
        </div>
        <div>
          <strong>FilmLogPro</strong>
          <small>{t("Analog logbook")}</small>
        </div>
      </div>
      <nav>
        {renderItems(main)}
        <div className="nav-sep" />
        <button
          className={`nav-link${screen === "settings" ? " active" : ""}`}
          aria-current={screen === "settings" ? "page" : undefined}
          onClick={() => setScreen("settings")}
        >
          <IconSettings />
          <span>{t("Settings")}</span>
        </button>
      </nav>
      <div className="vault">
        <small>{t("Vault")}</small>
        <span>{vaultInfo?.path ?? "—"}</span>
      </div>
    </aside>
  );
}
