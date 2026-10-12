import { useStore } from "./store";

const de: Record<string, string> = {
// DEEPL-BLOCK-START
  "Dashboard": "Dashboard",
  "Rolls": "Filme",
  "Gear": "Ausrüstung",
  "Stats": "Statistik",
  "Dev log": "Entwicklungslog",
  "Chemistry": "Chemie",
  "Settings": "Einstellungen",
  "Analog logbook": "Analoges Logbuch",
  "Workflow": "Workflow",
  "Vault": "Vault",
  "Search everything…": "Alles durchsuchen…",
  "Vault ready": "Vault bereit",
  "The logbook for your analog life — gear, rolls, frames, development.":
    "Das Logbuch für dein analoges Leben — Ausrüstung, Filme, Frames, Entwicklung.",
  "Choose Vault folder…": "Vault-Ordner wählen…",
  "Starting…": "Startet…",
  "Choose a Vault folder anywhere on your computer. FilmLogPro stores all rolls, dev sessions and inventories there as plain JSON files — no accounts, no cloud, fully portable and backup-friendly. Your scans stay where they are and are referenced in place.":
    "Wähle einen Vault-Ordner auf deinem Rechner. FilmLogPro speichert alle Filme, Entwicklungssitzungen und Inventare dort als einfache JSON-Dateien — keine Konten, keine Cloud, vollständig portabel und backup-freundlich. Deine Scans bleiben, wo sie sind, und werden nur verlinkt.",
  "Tip: a dedicated folder like D:\\FilmVault works best.":
    "Tipp: Ein eigener Ordner wie D:\\FilmVault funktioniert am besten.",
  "Rolls in vault": "Filme im Vault",
  "one JSON file per roll": "eine JSON-Datei pro Film",
  "Dev sessions": "Entwicklungssitzungen",
  "self-dev and lab": "Selbstentwicklung und Labor",
  "Keeper rate": "Keeper-Quote",
  "of rated frames": "von bewerteten Frames",
  "rate some frames first": "erst ein paar Frames bewerten",
  "In cameras": "In Kameras",
  "rolls currently loaded": "aktuell eingelegte Filme",
  "Awaiting development": "Warten auf Entwicklung",
  "Attention": "Beachtenswert",
  "Watch": "Beobachten",
  "Active rolls": "Aktive Filme",
  "no scans": "keine Scans",
  "frames": "Frames",
  "No active rolls — create one from the Rolls screen when you load film.":
    "Keine aktiven Filme — lege einen im Filme-Bereich an, wenn du einen Film einlegst.",
  "Recent keepers": "Aktuelle Keeper",
  "No keepers flagged yet — rate frames on a roll to build this list.":
    "Noch keine Keeper markiert — bewerte Frames in einem Film, um diese Liste zu füllen.",
  "Shooting": "Fotos machen",
  "Awaiting dev": "Wartet auf Entwicklung",
  "To scan": "Zum Scannen",
  "Scanning": "Scannen",
  "Archived": "Archiviert",
  "loaded": "geladen",
  "All": "Alle",
  "Loaded": "Beladen",
  "Shot": "Fotografiert",
  "Developed": "Entwickelt",
  "Scanned": "Gescannt",
  "New roll": "Neuer Film",
  "rolls in vault": "Filme im Vault",
  "no scans yet": "noch keine Scans",
  "keepers": "Keeper",
  "No rolls yet. Create one when you load film into a camera.":
    "Noch keine Filme. Lege einen an, wenn du einen Film in eine Kamera einlegst.",
  "No rolls": "Keine Filme",
  "in": "in",
  "Loading vault…": "Vault wird geladen…",
  "Cameras": "Kameras",
  "Lenses": "Objektive",
  "Maintenance log": "Wartungsprotokoll",
  "+ Add camera": "+ Kamera hinzufügen",
  "+ Add lens": "+ Objektiv hinzufügen",
  "+ Log maintenance": "+ Wartung eintragen",
  "No cameras yet — add your first body to start logging rolls against it.":
    "Noch keine Kameras — füge deine erste Kamera hinzu, um Filme zu loggen.",
  "No lenses yet.": "Noch keine Objektive.",
  "No maintenance logged yet — CLAs, light seals, shutter tests and batteries live here.":
    "Noch keine Wartung eingetragen — CLA, Lichtdichtungen, Verschlusstests und Batterien gehören hierher.",
  "Edit": "Bearbeiten",
  "Delete": "Löschen",
  "Lens": "Objektiv",
  "Mount": "Fassung",
  "Max aperture": "Lichtstärke",
  "Attached to": "Angeschlossen an",
  "Serial": "Seriennummer",
  "Condition": "Zustand",
  "Notes": "Notizen",
  "Date": "Datum",
  "Item": "Gegenstand",
  "Type": "Art",
  "Details": "Details",
  "Film format": "Filmformat",
  "Brand": "Marke",
  "Name (e.g. Nikon FM2)": "Name (z. B. Nikon FM2)",
  "Designation (e.g. Nikkor 50mm f/1.4)": "Bezeichnung (z. B. Nikkor 50mm f/1,4)",
  "Attached to camera": "Angeschlossen an Kamera",
  "— body only —": "— nur Gehäuse —",
  "Delete camera": "Kamera löschen",
  "Delete lens": "Objektiv löschen",
  "Vault location": "Vault-Speicherort",
  "Backup": "Backup",
  "Copies every vault JSON file into .filmlogpro\\backups\\ — scans are never copied.":
    "Kopiert jede Vault-JSON-Datei nach .filmlogpro\\backups\\ — Scans werden nie kopiert.",
  "Auto: off": "Auto: aus",
  "Auto: daily": "Auto: täglich",
  "Auto: weekly": "Auto: wöchentlich",
  "Back up now": "Jetzt sichern",
  "Backing up…": "Sichere…",
  "Backups…": "Backups…",
  "Switch vault…": "Vault wechseln…",
  "Reveal in Explorer": "Im Explorer anzeigen",
  "Appearance": "Darstellung",
  "Accent color": "Akzentfarbe",
  "Highlights, active states, progress bars.":
    "Farben für Highlights, aktive Zustände und Fortschrittsbalken.",
  "Theme": "Design",
  "The filmstrip stays dark in light mode — like a contact sheet on paper.":
    "Der Filmstreifen bleibt im Hell-Modus dunkel — wie ein Kontaktbogen auf Papier.",
  "Dark": "Dunkel",
  "Light": "Hell",
  "System": "System",
  "Density": "Dichte",
  "Compact tightens paddings to show more per screen.":
    "Kompakt reduziert Abstände, damit mehr auf den Bildschirm passt.",
  "Comfortable": "Standard",
  "Compact": "Kompakt",
  "Language": "Sprache",
  "Interface language — translations are embedded, nothing is fetched.": "Oberflächensprache — Übersetzungen sind eingebettet, es wird nichts geladen.",
  "Scan import": "Scan-Import",
  "Import mode": "Importmodus",
  "How scans on disk relate to your vault.":
    "Wie Scans auf der Festplatte mit deinem Vault zusammenhängen.",
  "Reference in place": "Referenz am Originalort",
  "Link to your existing scan folders — nothing is copied or moved. Light vault.":
    "Verlinkt deine vorhandenen Scan-Ordner — nichts wird kopiert oder verschoben. Leichter Vault.",
  "Copy into vault": "In Vault kopieren",
  "Duplicates scans into Vault\\Scans\\roll-XXX\\ on import — self-contained vault, larger backups.":
    "Kopiert Scans beim Import nach Vault\\Scans\\roll-XXX\\ — in sich geschlossener Vault, größere Backups.",
  "Data": "Daten",
  "Export": "Export",
  "Full JSON bundle or flat CSV of all rolls.":
    "Vollständiges JSON-Bundle oder CSV aller Filme.",
  "Export JSON": "JSON exportieren",
  "Export CSV": "CSV exportieren",
  "Trash": "Papierkorb",
  "Deleted rolls and sessions are kept here until you restore or purge them.":
    "Gelöschte Filme und Sitzungen bleiben hier, bis du sie wiederherstellst oder endgültig löschst.",
  "Browse Trash…": "Papierkorb öffnen…",
  "Delete all": "Alle löschen",
  "Restore": "Wiederherstellen",
  "Delete forever": "Endgültig löschen",
  "Danger zone": "Gefahrenzone",
  "Rebuilding the vault index lands in a later phase. Vault files are never touched automatically.":
    "Der Neuaufbau des Vault-Index folgt später. Vault-Dateien werden nie automatisch verändert.",
  "About": "Über",
  "Version": "Version",
  "License": "Lizenz",
  "Local-first JSON vault — no accounts, no cloud":
    "Lokaler JSON-Vault — keine Konten, keine Cloud",
  "all data stays in your vault": "alle Daten bleiben in deinem Vault",
  "unknown origin — cannot restore": "unbekannte Herkunft — Wiederherstellen nicht möglich",
  "No other vaults opened yet.": "Noch keine anderen Vaults geöffnet.",
  "Choose folder…": "Ordner wählen…",
  "Loading…": "Lädt…",
  "Cancel": "Abbrechen",
  "Save": "Speichern",
  "Close": "Schließen",
  "open": "offen",
  "Each vault is an independent logbook. The current vault stays untouched.":
    "Jeder Vault ist ein eigenständiges Logbuch. Der aktuelle Vault bleibt unverändert.",
  "Current": "Aktuell",
  "Recent vaults": "Zuletzt benutzte Vaults",
  "Trash is empty — deleted rolls and sessions land here first.":
    "Der Papierkorb ist leer — gelöschte Filme und Sitzungen landen zuerst hier.",
  "No backups yet — use \"Back up now\" to snapshot your vault.":
    "Noch keine Backups — nutze „Jetzt sichern“, um deinen Vault zu sichern.",
  "from": "aus",
// DEEPL-BLOCK-END
};

export function deTranslation(text: string): string {
  return de[text] ?? text;
}

export function useT(): (text: string) => string {
  const lang = useStore((s) => s.lang);
  return (text: string) => (lang === "de" ? deTranslation(text) : text);
}
