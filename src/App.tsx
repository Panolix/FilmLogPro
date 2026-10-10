import { useEffect } from "react";
import { useStore } from "./store";
import Sidebar from "./components/Sidebar";
import CommandPalette from "./components/CommandPalette";
import Dashboard from "./components/screens/Dashboard";
import GearScreen from "./components/gear/GearScreen";
import RollsScreen from "./components/rolls/RollsScreen";
import RollDetailScreen from "./components/rolls/RollDetailScreen";
import DevLogScreen from "./components/devlog/DevLogScreen";
import ChemistryScreen from "./components/chemistry/ChemistryScreen";
import StatsScreen from "./components/stats/StatsScreen";
import SettingsScreen from "./components/settings/SettingsScreen";
import Welcome from "./components/Welcome";

export default function App() {
  const vaultPath = useStore((s) => s.vaultPath);
  const screen = useStore((s) => s.screen);
  const rolls = useStore((s) => s.rolls);
  const selectedRollId = useStore((s) => s.selectedRollId);
  const paletteOpen = useStore((s) => s.paletteOpen);
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);
  const bootstrap = useStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(!useStore.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setPaletteOpen]);

  if (!vaultPath) {
    return <Welcome />;
  }

  const selectedRoll = rolls?.find((r) => r.id === selectedRollId) ?? null;

  return (
    <>
      <Sidebar />
      <main className="main">
        {screen === "dashboard" && <Dashboard />}
        {screen === "rolls" &&
          (selectedRoll ? <RollDetailScreen roll={selectedRoll} /> : <RollsScreen />)}
        {screen === "gear" && <GearScreen />}
        {screen === "stats" && <StatsScreen />}
        {screen === "devlog" && <DevLogScreen />}
        {screen === "chemistry" && <ChemistryScreen />}
        {screen === "settings" && <SettingsScreen />}
      </main>
      {paletteOpen && <CommandPalette />}
    </>
  );
}
