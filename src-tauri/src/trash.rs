use serde::Serialize;
use std::fs;
use std::path::Path;
use tauri::State;

use crate::vault::{safe_join, with_vault, VaultState};

/// Builds a collision-free trash name that keeps the original extension last
/// (e.g. `Rolls__r1~1730000000000.json`) so the restored file stays a `.json`.
fn trashed_collision_name(name: &str, suffix: u128) -> String {
    let path = Path::new(name);
    match (
        path.file_stem().and_then(|s| s.to_str()),
        path.extension().and_then(|e| e.to_str()),
    ) {
        (Some(stem), Some(ext)) if !stem.is_empty() && !ext.is_empty() => {
            format!("{}~{}.{}", stem, suffix, ext)
        }
        _ => format!("{}~{}", name, suffix),
    }
}

/// Recovers the original file name from a trashed name, stripping collision
/// markers from both the current format (`name~123.json`) and the legacy
/// format (`name.json-123`).
fn restore_name_from_trash(rest: &str) -> String {
    if let Some((stem, ext)) = rest.rsplit_once('.') {
        if !stem.is_empty() && !ext.is_empty() && !ext.contains(['/', '\\']) {
            if let Some((base, suffix)) = stem.rsplit_once('~') {
                if !base.is_empty()
                    && !suffix.is_empty()
                    && suffix.chars().all(|c| c.is_ascii_digit())
                {
                    return format!("{}.{}", base, ext);
                }
            }
            if let Some(suffix) = ext.strip_prefix("json-") {
                if !stem.is_empty()
                    && !suffix.is_empty()
                    && suffix.chars().all(|c| c.is_ascii_digit())
                {
                    return format!("{}.json", stem);
                }
            }
        }
    } else if let Some((base, suffix)) = rest.rsplit_once('~') {
        if !base.is_empty() && !suffix.is_empty() && suffix.chars().all(|c| c.is_ascii_digit()) {
            return base.to_string();
        }
    }
    rest.to_string()
}

pub(crate) fn trash_file_at(root: &Path, rel_path: &str) -> Result<(), String> {
    let path = safe_join(root, rel_path)?;
    if !path.exists() {
        return Ok(());
    }
    let trash = root.join("Trash");
    fs::create_dir_all(&trash).map_err(|e| format!("Failed to create Trash: {}", e))?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Invalid file name")?;
    let rel_norm = rel_path.replace('\\', "/");
    let origin = rel_norm.split('/').next().unwrap_or("").to_string();
    let trashed_name = if origin.is_empty() || origin == name {
        name.to_string()
    } else {
        format!("{}__{}", origin, name)
    };
    let mut target = trash.join(trashed_name.as_str());
    if target.exists() {
        let mut suffix = stamp;
        while target.exists() {
            target = trash.join(trashed_collision_name(&trashed_name, suffix));
            suffix += 1;
        }
    }
    fs::rename(&path, &target).map_err(|e| format!("Failed to move to Trash: {}", e))
}

#[tauri::command]
pub(crate) fn trash_file(rel_path: String, state: State<'_, VaultState>) -> Result<(), String> {
    with_vault(&state, |root| trash_file_at(root, &rel_path))
}

#[derive(Serialize)]
pub(crate) struct TrashItem {
    pub(crate) name: String,
    pub(crate) origin: Option<String>,
}

const TRASH_ORIGINS: [&str; 3] = ["Rolls", "Dev Sessions", "Exports"];

pub(crate) fn list_trash_at(root: &Path) -> Result<Vec<TrashItem>, String> {
    let trash = root.join("Trash");
    let mut items: Vec<TrashItem> = Vec::new();
    let entries = match fs::read_dir(&trash) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(items),
        Err(e) => return Err(format!("Failed to read Trash: {}", e)),
    };
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read Trash: {}", e))?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            let origin = name.split("__").next().and_then(|prefix| {
                if TRASH_ORIGINS.contains(&prefix) {
                    Some(prefix.to_string())
                } else {
                    None
                }
            });
            items.push(TrashItem {
                name: name.to_string(),
                origin,
            });
        }
    }
    items.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(items)
}

#[tauri::command]
pub(crate) fn list_trash(state: State<'_, VaultState>) -> Result<Vec<TrashItem>, String> {
    with_vault(&state, list_trash_at)
}

/// Restores a trashed file to its origin folder and returns its vault-relative
/// path (e.g. `Rolls/<id>.json`) so callers can reconcile references.
fn restore_from_trash_at(root: &Path, name: &str) -> Result<String, String> {
    if name.contains('/') || name.contains('\\') || name.contains("..") {
        return Err("Invalid file name".to_string());
    }
    let src = root.join("Trash").join(name);
    if !src.is_file() {
        return Err("File not found in Trash".to_string());
    }
    let (origin, rest) = match name.split_once("__") {
        Some((prefix, rest)) if TRASH_ORIGINS.contains(&prefix) => (prefix, rest.to_string()),
        _ => return Err("Cannot determine original location for this file".to_string()),
    };
    let file = restore_name_from_trash(&rest);
    if file.is_empty() || file.contains('/') || file.contains('\\') || file.contains("..") {
        return Err("Invalid file name".to_string());
    }
    let dir = root.join(origin);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to open folder: {}", e))?;
    let mut target = dir.join(&file);
    let mut suffix = 1;
    while target.exists() {
        target = dir.join(format!("restored-{}-{}", suffix, file));
        suffix += 1;
    }
    fs::rename(&src, &target).map_err(|e| format!("Failed to restore: {}", e))?;
    Ok(target
        .strip_prefix(root)
        .map(|path| path.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| target.to_string_lossy().to_string()))
}

#[tauri::command]
pub(crate) fn restore_from_trash(
    name: String,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    with_vault(&state, |root| restore_from_trash_at(root, &name))
}

fn delete_permanent_at(root: &Path, name: &str) -> Result<(), String> {
    if name.contains('/') || name.contains('\\') || name.contains("..") {
        return Err("Invalid file name".to_string());
    }
    let path = root.join("Trash").join(name);
    if path.is_file() {
        fs::remove_file(&path).map_err(|e| format!("Failed to delete: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn delete_permanent(name: String, state: State<'_, VaultState>) -> Result<(), String> {
    with_vault(&state, |root| delete_permanent_at(root, &name))
}

#[tauri::command]
pub(crate) fn empty_trash(state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| {
        let trash = root.join("Trash");
        let mut count = 0;
        let entries = match fs::read_dir(&trash) {
            Ok(entries) => entries,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(0),
            Err(e) => return Err(format!("Failed to read Trash: {}", e)),
        };
        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to read Trash: {}", e))?;
            let path = entry.path();
            if path.is_file() {
                fs::remove_file(&path)
                    .map_err(|e| format!("Failed to delete {}: {}", path.display(), e))?;
                count += 1;
            }
        }
        Ok(count)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::test_helpers::temp_root;
    use crate::vault::{count_json_files, init_vault_at, write_json_at};

    #[test]
    fn trash_list_restore_roundtrip() {
        let root = temp_root("trash");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "number": 1 })).unwrap();
        trash_file_at(&root, "Rolls/r1.json").unwrap();
        assert_eq!(count_json_files(&root.join("Rolls")), 0);
        let items = list_trash_at(&root).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].origin.as_deref(), Some("Rolls"));
        restore_from_trash_at(&root, &items[0].name).unwrap();
        assert_eq!(count_json_files(&root.join("Rolls")), 1);
        assert!(list_trash_at(&root).unwrap().is_empty());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn trash_collision_gets_unique_names() {
        let root = temp_root("collision");
        init_vault_at(&root).unwrap();
        for number in 1..3 {
            write_json_at(
                &root,
                "Rolls/same.json",
                &serde_json::json!({ "number": number }),
            )
            .unwrap();
            trash_file_at(&root, "Rolls/same.json").unwrap();
        }
        let items = list_trash_at(&root).unwrap();
        assert_eq!(items.len(), 2);
        assert_ne!(items[0].name, items[1].name);
        assert!(items.iter().all(|item| item.name.ends_with(".json")));

        // Restoring the colliding trashed file must reproduce a valid `.json`
        // file with the original name so the vault keeps seeing it.
        let collided = items
            .iter()
            .find(|item| item.name != "Rolls__same.json")
            .unwrap();
        restore_from_trash_at(&root, &collided.name).unwrap();
        assert!(root.join("Rolls").join("same.json").is_file());
        assert_eq!(count_json_files(&root.join("Rolls")), 1);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn legacy_collision_trash_name_restores_json() {
        let root = temp_root("legacytrash");
        init_vault_at(&root).unwrap();
        let legacy_name = "Rolls__same.json-1700000000000";
        fs::write(root.join("Trash").join(legacy_name), r#"{"number": 1}"#).unwrap();
        restore_from_trash_at(&root, legacy_name).unwrap();
        assert!(root.join("Rolls").join("same.json").is_file());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn delete_permanent_removes_file() {
        let root = temp_root("purge");
        init_vault_at(&root).unwrap();
        write_json_at(
            &root,
            "Dev Sessions/s1.json",
            &serde_json::json!({ "date": "2026" }),
        )
        .unwrap();
        trash_file_at(&root, "Dev Sessions/s1.json").unwrap();
        let items = list_trash_at(&root).unwrap();
        assert_eq!(items[0].origin.as_deref(), Some("Dev Sessions"));
        delete_permanent_at(&root, &items[0].name).unwrap();
        assert!(list_trash_at(&root).unwrap().is_empty());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn restore_rejects_unknown_origin() {
        let root = temp_root("unknown");
        init_vault_at(&root).unwrap();
        fs::write(root.join("Trash").join("mystery.json"), "{}").unwrap();
        let items = list_trash_at(&root).unwrap();
        assert_eq!(items[0].origin, None);
        assert!(restore_from_trash_at(&root, "mystery.json").is_err());
        assert!(delete_permanent_at(&root, "mystery.json").is_ok());
        fs::remove_dir_all(&root).unwrap();
    }
}
