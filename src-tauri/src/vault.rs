use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

use crate::backup::{prune_snapshots_to, MAX_SNAPSHOTS};

pub(crate) const VAULT_DIRS: &[&str] =
    &["Rolls", "Dev Sessions", "Exports", "Trash", ".filmlogpro"];
pub(crate) const GEAR_FILE: &str = "gear.json";
pub(crate) const CHEMISTRY_FILE: &str = "chemistry.json";

#[derive(Default)]
pub struct VaultState(Mutex<Option<PathBuf>>);

#[derive(Serialize)]
pub struct VaultInfo {
    pub(crate) path: String,
}

pub(crate) fn count_json_files(dir: &Path) -> u32 {
    let mut count = 0;
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
                count += 1;
            }
        }
    }
    count
}

fn build_info(path: &Path) -> VaultInfo {
    VaultInfo {
        path: path.to_string_lossy().to_string(),
    }
}

pub(crate) fn safe_join(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if rel.contains('\\') {
        return Err(format!("Invalid path component in: {}", rel));
    }
    let rel_trimmed = rel.trim_start_matches('/');
    let mut out = root.to_path_buf();
    for comp in Path::new(rel_trimmed).components() {
        match comp {
            Component::Normal(part) => out.push(part),
            _ => return Err(format!("Invalid path component in: {}", rel)),
        }
    }
    Ok(out)
}

pub(crate) fn with_vault<F, T>(state: &VaultState, f: F) -> Result<T, String>
where
    F: FnOnce(&Path) -> Result<T, String>,
{
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    match guard.as_ref() {
        Some(root) => f(root),
        None => Err("No vault selected".to_string()),
    }
}

pub(crate) fn ensure_extension(path: &Path, allowed: &[&str]) -> Result<(), String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if allowed.iter().any(|allowed_ext| *allowed_ext == ext) {
        Ok(())
    } else {
        Err(format!("Unsupported file type for {}", path.display()))
    }
}

pub(crate) fn init_vault_at(root: &Path) -> Result<VaultInfo, String> {
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", root.display()));
    }
    for dir in VAULT_DIRS {
        fs::create_dir_all(root.join(dir))
            .map_err(|e| format!("Failed to create {}: {}", dir, e))?;
    }
    let gear = root.join(GEAR_FILE);
    if !gear.exists() {
        fs::write(&gear, r#"{"cameras":[],"lenses":[],"maintenance":[]}"#)
            .map_err(|e| format!("Failed to seed gear.json: {}", e))?;
    }
    let chemistry = root.join(CHEMISTRY_FILE);
    if !chemistry.exists() {
        fs::write(
            &chemistry,
            r#"{"filmStock":[],"chemistry":[],"shoppingList":[]}"#,
        )
        .map_err(|e| format!("Failed to seed chemistry.json: {}", e))?;
    }
    prune_snapshots_to(root, MAX_SNAPSHOTS).ok();
    Ok(build_info(root))
}

#[tauri::command]
pub(crate) fn init_vault(path: String, state: State<'_, VaultState>) -> Result<VaultInfo, String> {
    let root = PathBuf::from(&path);
    let info = init_vault_at(&root)?;
    *state.0.lock().map_err(|e| e.to_string())? = Some(root);
    Ok(info)
}

pub(crate) fn read_json_at(root: &Path, rel_path: &str) -> Result<serde_json::Value, String> {
    let path = safe_join(root, rel_path)?;
    let raw =
        fs::read_to_string(&path).map_err(|e| format!("Failed to read {}: {}", rel_path, e))?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid JSON in {}: {}", rel_path, e))
}

#[tauri::command]
pub(crate) fn read_json(
    rel_path: String,
    state: State<'_, VaultState>,
) -> Result<serde_json::Value, String> {
    with_vault(&state, |root| read_json_at(root, &rel_path))
}

pub(crate) fn write_json_at(
    root: &Path,
    rel_path: &str,
    value: &serde_json::Value,
) -> Result<(), String> {
    let path = safe_join(root, rel_path)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create folder: {}", e))?;
    }
    let serialized =
        serde_json::to_string_pretty(value).map_err(|e| format!("Failed to serialize: {}", e))?;
    let tmp = path.with_extension(format!("json.{}.tmp", uuid::Uuid::new_v4().simple()));
    let write_result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(serialized.as_bytes())?;
        file.sync_all()
    })();
    if let Err(e) = write_result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Failed to write: {}", e));
    }
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Failed to finalize write: {}", e)
    })?;
    #[cfg(unix)]
    {
        if let Some(parent) = path.parent() {
            if let Ok(dir) = fs::File::open(parent) {
                let _ = dir.sync_all();
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn write_json(
    rel_path: String,
    value: serde_json::Value,
    state: State<'_, VaultState>,
) -> Result<(), String> {
    with_vault(&state, |root| write_json_at(root, &rel_path, &value))
}

fn list_json_at(root: &Path, rel_dir: &str) -> Result<Vec<String>, String> {
    let dir = safe_join(root, rel_dir)?;
    let mut names = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed to read {}: {}", rel_dir, e))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read {}: {}", rel_dir, e))?;
        let path = entry.path();
        if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                names.push(name.to_string());
            }
        }
    }
    names.sort();
    Ok(names)
}

#[tauri::command]
pub(crate) fn list_json(
    rel_dir: String,
    state: State<'_, VaultState>,
) -> Result<Vec<String>, String> {
    with_vault(&state, |root| list_json_at(root, &rel_dir))
}

fn quarantine_file_at(root: &Path, rel_path: &str) -> Result<String, String> {
    if !rel_path.ends_with(".json") {
        return Err("Only vault JSON files can be quarantined".to_string());
    }
    let source = safe_join(root, rel_path)?;
    if !source.is_file() {
        return Err(format!("Not a file: {}", rel_path));
    }
    let name = source
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file.json");
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let dir = root.join(".filmlogpro").join("quarantine");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create quarantine folder: {}", e))?;
    let dest = dir.join(format!(
        "{}-{}-{}",
        stamp,
        uuid::Uuid::new_v4().simple(),
        name
    ));
    fs::rename(&source, &dest).map_err(|e| format!("Failed to quarantine {}: {}", rel_path, e))?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub(crate) fn quarantine_file(
    rel_path: String,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    with_vault(&state, |root| quarantine_file_at(root, &rel_path))
}

#[cfg(test)]
pub(crate) mod test_helpers {
    use std::fs;
    use std::path::PathBuf;

    pub(crate) fn temp_root(tag: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("filmlogpro-test-{}-{}", tag, uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }
}

#[cfg(test)]
mod tests {
    use super::test_helpers::temp_root;
    use super::*;

    #[test]
    fn init_seeds_vault() {
        let root = temp_root("init");
        let info = init_vault_at(&root).unwrap();
        assert_eq!(info.path, root.to_string_lossy());
        assert!(root.join("Rolls").is_dir());
        assert!(root.join("Dev Sessions").is_dir());
        assert!(root.join("Trash").is_dir());
        assert!(root.join("gear.json").is_file());
        assert!(root.join("chemistry.json").is_file());
        let gear = fs::read_to_string(root.join("gear.json")).unwrap();
        assert!(gear.contains("cameras"));
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn write_read_roundtrip_rejects_traversal() {
        let root = temp_root("io");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "number": 1 })).unwrap();
        let value = read_json_at(&root, "Rolls/r1.json").unwrap();
        assert_eq!(value["number"], 1);
        assert!(read_json_at(&root, "../gear.json").is_err());
        assert!(safe_join(&root, "..\\gear.json").is_err());
        assert!(safe_join(&root, "Rolls/../../gear.json").is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn list_json_reports_read_errors() {
        let root = temp_root("listerr");
        init_vault_at(&root).unwrap();
        fs::remove_dir_all(root.join("Rolls")).unwrap();
        assert!(list_json_at(&root, "Rolls").is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn quarantine_moves_bad_json_out_of_the_vault() {
        let root = temp_root("quarantine");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/bad.json", &serde_json::json!({ "id": "bad" })).unwrap();
        let moved = PathBuf::from(quarantine_file_at(&root, "Rolls/bad.json").unwrap());
        assert!(!root.join("Rolls/bad.json").exists());
        assert!(moved.is_file());
        assert!(moved.to_string_lossy().contains(".filmlogpro"));
        assert!(quarantine_file_at(&root, "Rolls/missing.json").is_err());
        assert!(quarantine_file_at(&root, "notes.txt").is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn write_json_leaves_no_temp_files() {
        let root = temp_root("tmpclean");
        init_vault_at(&root).unwrap();
        for n in 0..5 {
            write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "n": n })).unwrap();
        }
        let entries: Vec<String> = fs::read_dir(root.join("Rolls"))
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        assert_eq!(entries, vec!["r1.json".to_string()]);
        let value = read_json_at(&root, "Rolls/r1.json").unwrap();
        assert_eq!(value["n"], 4);
        fs::remove_dir_all(&root).unwrap();
    }
}
