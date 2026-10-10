import type { ReactElement } from "react";
import type { Screen } from "../types";
import {
  IconChemistry,
  IconDashboard,
  IconDevLog,
  IconGear,
  IconRolls,
  IconSettings,
  IconStats,
} from "./icons";
import { useStore } from "../store";

interface NavItem {
  id: Screen;
  label: string;
  icon: ReactElement;
  count?: number;
}

export default function Sidebar() {
  const screen = useStore((s) => s.screen);
  const setScreen = useStore((s) => s.setScreen);
  const vaultInfo = useStore((s) => s.vaultInfo);
  const gear = useStore((s) => s.gear);
  const rolls = useStore((s) => s.rolls);
  const sessions = useStore((s) => s.sessions);

  const gearCount = gear ? gear.cameras.length + gear.lenses.length : undefined;

  const main: NavItem[] = [
    { id: "dashboard", label: "Dashboard", icon: <IconDashboard /> },
    { id: "rolls", label: "Rolls", icon: <IconRolls />, count: rolls?.length },
    { id: "gear", label: "Gear", icon: <IconGear />, count: gearCount },
    { id: "stats", label: "Stats", icon: <IconStats /> },
  ];

  const workflow: NavItem[] = [
    { id: "devlog", label: "Dev log", icon: <IconDevLog />, count: sessions?.length },
    { id: "chemistry", label: "Chemistry", icon: <IconChemistry /> },
  ];

  const renderItems = (items: NavItem[]) =>
    items.map((item) => (
      <button
        key={item.id}
        className={`nav-link${screen === item.id ? " active" : ""}`}
        onClick={() => setScreen(item.id)}
      >
        {item.icon}
        <span>{item.label}</span>
        {item.count != null && <span className="nav-count">{item.count}</span>}
      </button>
    ));

  return (
    <aside className="sidebar">
      <div className="logo">
        <div className="logo-mark">
          <span />
        </div>
        <div>
          <strong>FilmLogPro</strong>
          <small>Analog logbook</small>
        </div>
      </div>
      <nav>
        {renderItems(main)}
        <div className="nav-sep" />
        <div className="nav-label">Workflow</div>
        {renderItems(workflow)}
        <div className="nav-sep" />
        <button
          className={`nav-link${screen === "settings" ? " active" : ""}`}
          onClick={() => setScreen("settings")}
        >
          <IconSettings />
          <span>Settings</span>
        </button>
      </nav>
      <div className="vault">
        <small>Vault</small>
        <span>{vaultInfo?.path ?? "—"}</span>
      </div>
    </aside>
  );
}
