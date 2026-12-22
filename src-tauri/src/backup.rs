use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::State;

use crate::vault::{count_json_files, with_vault, VaultState};

pub(crate) fn copy_json_dir(src_dir: &Path, dest_dir: &Path) -> Result<u32, String> {
    let mut copied = 0;
    if !src_dir.is_dir() {
        return Ok(0);
    }
    fs::create_dir_all(dest_dir).map_err(|e| format!("Failed to create backup folder: {}", e))?;
    let entries = fs::read_dir(src_dir)
        .map_err(|e| format!("Failed to read {}: {}", src_dir.display(), e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
            if let Some(name) = path.file_name() {
                fs::copy(&path, dest_dir.join(name))
                    .map_err(|e| format!("Failed to copy {}: {}", name.to_string_lossy(), e))?;
                copied += 1;
            }
        }
    }
    Ok(copied)
}

const MAX_BACKUPS: usize = 10;
pub(crate) const MAX_SNAPSHOTS: usize = 100;

fn prune_backups_to(root: &Path, max: usize) -> Result<u32, String> {
    prune_backups_to_protected(root, max, &[])
}

/// Prunes old `backup-*` directories inside `backups_dir` to `max`, never
/// deleting any directory named in `protect`. Protected backups still count
/// toward `max`; when one sits inside the prune window it is skipped rather than
/// removed.
fn prune_backups_dir(backups: &Path, max: usize, protect: &[&str]) -> Result<u32, String> {
    let entries = match fs::read_dir(backups) {
        Ok(entries) => entries,
        Err(_) => return Ok(0),
    };
    let mut dirs: Vec<(u128, PathBuf, String)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let name = match path.file_name().and_then(|n| n.to_str()) {
            Some(name) if name.starts_with("backup-") => name.to_string(),
            _ => continue,
        };
        let created = name
            .trim_start_matches("backup-")
            .parse::<u128>()
            .unwrap_or(0);
        dirs.push((created, path, name));
    }
    if dirs.len() <= max {
        return Ok(0);
    }
    dirs.sort_by_key(|dir| std::cmp::Reverse(dir.0));
    let mut removed = 0;
    for (_, path, name) in dirs.into_iter().skip(max) {
        if protect.contains(&name.as_str()) {
            continue;
        }
        fs::remove_dir_all(&path).map_err(|e| format!("Failed to prune backup: {}", e))?;
        removed += 1;
    }
    Ok(removed)
}

/// Prunes old backups to `max`, never deleting any directory named in `protect`.
fn prune_backups_to_protected(root: &Path, max: usize, protect: &[&str]) -> Result<u32, String> {
    prune_backups_dir(&root.join(".filmlogpro").join("backups"), max, protect)
}

pub(crate) fn prune_snapshots_to(root: &Path, max: usize) -> Result<u32, String> {
    let dir = root.join(".filmlogpro").join("snapshots");
    let entries = match fs::read_dir(&dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(0),
    };
    let mut files: Vec<(u128, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let stamp = path
            .file_name()
            .and_then(|n| n.to_str())
            .and_then(|n| n.strip_suffix(".json"))
            .and_then(|n| n.rsplit('-').next())
            .and_then(|n| n.parse::<u128>().ok())
            .unwrap_or(0);
        files.push((stamp, path));
    }
    if files.len() <= max {
        return Ok(0);
    }
    files.sort_by_key(|file| std::cmp::Reverse(file.0));
    let mut removed = 0;
    for (_, path) in files.into_iter().skip(max) {
        fs::remove_file(&path).map_err(|e| format!("Failed to prune snapshot: {}", e))?;
        removed += 1;
    }
    Ok(removed)
}

fn new_dated_dir(parent: &Path) -> Result<PathBuf, String> {
    let mut stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .map_err(|e| e.to_string())?;
    let mut backup_dir = parent.join(format!("backup-{}", stamp));
    while backup_dir.exists() {
        stamp += 1;
        backup_dir = parent.join(format!("backup-{}", stamp));
    }
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Failed to create backup folder: {}", e))?;
    Ok(backup_dir)
}

fn new_backup_dir(root: &Path) -> Result<PathBuf, String> {
    new_dated_dir(&root.join(".filmlogpro").join("backups"))
}

fn write_backup_contents(root: &Path, backup_dir: &Path) -> Result<u32, String> {
    let mut total = 0;
    total += copy_json_dir(root, backup_dir)?;
    total += copy_json_dir(&root.join("Rolls"), &backup_dir.join("Rolls"))?;
    total += copy_json_dir(&root.join("Dev Sessions"), &backup_dir.join("Dev Sessions"))?;
    Ok(total)
}

/// Writes a full snapshot without pruning anything. Used before restores/imports
/// where pruning could race with the operation in progress.
fn snapshot_vault_at(root: &Path) -> Result<PathBuf, String> {
    let backup_dir = new_backup_dir(root)?;
    match write_backup_contents(root, &backup_dir) {
        Ok(total) if total > 0 => Ok(backup_dir),
        Ok(_) => {
            let _ = fs::remove_dir_all(&backup_dir);
            Err("Nothing to back up — vault has no JSON files yet".to_string())
        }
        Err(error) => {
            let _ = fs::remove_dir_all(&backup_dir);
            Err(error)
        }
    }
}

pub(crate) fn backup_vault_at(root: &Path) -> Result<String, String> {
    let backup_dir = new_backup_dir(root)?;
    let total = match write_backup_contents(root, &backup_dir) {
        Ok(total) => total,
        Err(error) => {
            let _ = fs::remove_dir_all(&backup_dir);
            return Err(error);
        }
    };
    if total == 0 {
        let _ = fs::remove_dir_all(&backup_dir);
        return Err("Nothing to back up — vault has no JSON files yet".to_string());
    }
    prune_backups_to(root, MAX_BACKUPS).ok();
    Ok(backup_dir.to_string_lossy().to_string())
}

/// Writes a full vault snapshot into `dest_root/backup-<timestamp>` for
/// off-vault safekeeping and rotates old external backups there.
fn backup_vault_external_at(root: &Path, dest_root: &Path) -> Result<String, String> {
    let backup_dir = new_dated_dir(dest_root)?;
    let total = match write_backup_contents(root, &backup_dir) {
        Ok(total) => total,
        Err(error) => {
            let _ = fs::remove_dir_all(&backup_dir);
            return Err(error);
        }
    };
    if total == 0 {
        let _ = fs::remove_dir_all(&backup_dir);
        return Err("Nothing to back up — vault has no JSON files yet".to_string());
    }
    prune_backups_dir(dest_root, MAX_BACKUPS, &[]).ok();
    Ok(backup_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub(crate) fn backup_vault(
    external_dir: Option<String>,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    with_vault(&state, |root| {
        let internal = backup_vault_at(root)?;
        if let Some(dest) = external_dir.filter(|dir| !dir.trim().is_empty()) {
            if let Err(error) = backup_vault_external_at(root, Path::new(&dest)) {
                return Err(format!(
                    "Vault backup was saved to {}, but the external backup failed: {}",
                    internal, error
                ));
            }
        }
        Ok(internal)
    })
}

#[derive(Serialize)]
pub(crate) struct BackupEntry {
    pub(crate) name: String,
    pub(crate) created_ms: u128,
    pub(crate) files: u32,
}

pub(crate) fn list_backups_at(root: &Path) -> Result<Vec<BackupEntry>, String> {
    let backups = root.join(".filmlogpro").join("backups");
    let mut entries: Vec<BackupEntry> = Vec::new();
    let dirs = match fs::read_dir(&backups) {
        Ok(dirs) => dirs,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(entries),
        Err(e) => return Err(format!("Failed to read backups: {}", e)),
    };
    for dir in dirs {
        let dir = dir.map_err(|e| format!("Failed to read backups: {}", e))?;
        let path = dir.path();
        if !path.is_dir() {
            continue;
        }
        let name = match path.file_name().and_then(|n| n.to_str()) {
            Some(n) if n.starts_with("backup-") => n.to_string(),
            _ => continue,
        };
        let created_ms = name
            .trim_start_matches("backup-")
            .parse::<u128>()
            .unwrap_or(0);
        let mut files = count_json_files(&path);
        files += count_json_files(&path.join("Rolls"));
        files += count_json_files(&path.join("Dev Sessions"));
        entries.push(BackupEntry {
            name,
            created_ms,
            files,
        });
    }
    entries.sort_by_key(|entry| std::cmp::Reverse(entry.created_ms));
    Ok(entries)
}

#[tauri::command]
pub(crate) fn list_backups(state: State<'_, VaultState>) -> Result<Vec<BackupEntry>, String> {
    with_vault(&state, list_backups_at)
}

fn restore_backup_at(root: &Path, name: &str) -> Result<u32, String> {
    if name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !name.starts_with("backup-")
    {
        return Err("Invalid backup name".to_string());
    }
    let backup = root.join(".filmlogpro").join("backups").join(name);
    if !backup.is_dir() {
        return Err("Backup not found".to_string());
    }
    let backup_files = count_json_files(&backup)
        + count_json_files(&backup.join("Rolls"))
        + count_json_files(&backup.join("Dev Sessions"));
    if backup_files == 0 {
        return Err("Backup is empty".to_string());
    }
    // Snapshot the current state first (without pruning, so the backup being
    // restored can never be removed by rotation) so an accidental restore can
    // itself be undone.
    let _snapshot = snapshot_vault_at(root).ok();
    let mut restored = 0;
    restored += copy_json_dir(&backup, root)?;
    restored += copy_json_dir(&backup.join("Rolls"), &root.join("Rolls"))?;
    restored += copy_json_dir(&backup.join("Dev Sessions"), &root.join("Dev Sessions"))?;
    if restored == 0 {
        return Err("Backup is empty".to_string());
    }
    prune_backups_to_protected(root, MAX_BACKUPS, &[name]).ok();
    Ok(restored)
}

#[tauri::command]
pub(crate) fn restore_backup(name: String, state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| restore_backup_at(root, &name))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::test_helpers::temp_root;
    use crate::vault::{init_vault_at, write_json_at, CHEMISTRY_FILE, GEAR_FILE};

    #[test]
    fn backup_writes_copy_of_vault() {
        let root = temp_root("backup");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "number": 1 })).unwrap();
        let backup_path = backup_vault_at(&root).unwrap();
        let backup = PathBuf::from(&backup_path);
        assert!(backup.join("gear.json").is_file());
        assert!(backup.join("Rolls").join("r1.json").is_file());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn restore_backup_snapshots_current_state() {
        let root = temp_root("restoresnapshot");
        init_vault_at(&root).unwrap();
        write_json_at(
            &root,
            GEAR_FILE,
            &serde_json::json!({ "cameras": [{ "id": "c1" }], "lenses": [], "maintenance": [] }),
        )
        .unwrap();
        let backup = root.join(".filmlogpro").join("backups").join("backup-1");
        fs::create_dir_all(&backup).unwrap();
        fs::write(
            backup.join(GEAR_FILE),
            r#"{"cameras":[],"lenses":[],"maintenance":[]}"#,
        )
        .unwrap();
        let restored = restore_backup_at(&root, "backup-1").unwrap();
        assert_eq!(restored, 1);
        let dirs: Vec<PathBuf> = fs::read_dir(root.join(".filmlogpro").join("backups"))
            .unwrap()
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| path != &backup && path.is_dir())
            .collect();
        assert_eq!(dirs.len(), 1);
        let saved = fs::read_to_string(dirs[0].join(GEAR_FILE)).unwrap();
        assert!(saved.contains("c1"));
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn restore_oldest_backup_when_backup_list_is_full() {
        let root = temp_root("restoreoldest");
        init_vault_at(&root).unwrap();
        let dir = root.join(".filmlogpro").join("backups");
        for stamp in 1..=10u128 {
            let backup = dir.join(format!("backup-{}", stamp));
            fs::create_dir_all(&backup).unwrap();
            fs::write(backup.join(GEAR_FILE), format!(r#"{{"marker":{}}}"#, stamp)).unwrap();
        }
        let restored = restore_backup_at(&root, "backup-1").unwrap();
        assert_eq!(restored, 1);
        assert!(dir.join("backup-1").is_dir());
        let gear = fs::read_to_string(root.join(GEAR_FILE)).unwrap();
        assert!(gear.contains(r#""marker":1"#));
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn prune_backups_keeps_newest() {
        let root = temp_root("prunebackups");
        init_vault_at(&root).unwrap();
        let dir = root.join(".filmlogpro").join("backups");
        for stamp in 1..=13 {
            fs::create_dir_all(dir.join(format!("backup-{}", stamp))).unwrap();
        }
        fs::create_dir_all(dir.join("junk")).unwrap();
        let removed = prune_backups_to(&root, 10).unwrap();
        assert_eq!(removed, 3);
        assert!(dir.join("backup-13").is_dir());
        assert!(dir.join("backup-4").is_dir());
        assert!(!dir.join("backup-3").exists());
        assert!(dir.join("junk").is_dir());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn prune_snapshots_keeps_newest() {
        let root = temp_root("prunesnapshots");
        init_vault_at(&root).unwrap();
        let dir = root.join(".filmlogpro").join("snapshots");
        fs::create_dir_all(&dir).unwrap();
        for stamp in 1..=5 {
            fs::write(dir.join(format!("gear-{}.json", stamp)), "{}").unwrap();
        }
        let removed = prune_snapshots_to(&root, 3).unwrap();
        assert_eq!(removed, 2);
        assert!(dir.join("gear-5.json").exists());
        assert!(dir.join("gear-4.json").exists());
        assert!(!dir.join("gear-2.json").exists());
        assert!(!dir.join("gear-1.json").exists());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn external_backup_copies_vault_and_rotates() {
        let root = temp_root("extbackup");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "number": 1 })).unwrap();
        let dest = temp_root("extdest");
        for stamp in 1..=MAX_BACKUPS as u128 {
            fs::create_dir_all(dest.join(format!("backup-{}", stamp))).unwrap();
        }

        let backup = PathBuf::from(backup_vault_external_at(&root, &dest).unwrap());
        assert!(backup.join(GEAR_FILE).is_file());
        assert!(backup.join(CHEMISTRY_FILE).is_file());
        assert!(backup.join("Rolls").join("r1.json").is_file());
        let dirs: Vec<PathBuf> = fs::read_dir(&dest)
            .unwrap()
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| path.is_dir())
            .collect();
        assert_eq!(dirs.len(), MAX_BACKUPS);
        assert!(!dest.join("backup-1").exists());
        assert!(list_backups_at(&root).unwrap().is_empty());

        fs::remove_dir_all(&root).unwrap();
        fs::remove_dir_all(&dest).unwrap();
    }

    #[test]
    fn external_backup_reports_unusable_target() {
        let root = temp_root("extfail");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &serde_json::json!({ "number": 1 })).unwrap();
        let dest_file = root.join("not-a-folder");
        fs::write(&dest_file, "x").unwrap();
        assert!(backup_vault_external_at(&root, &dest_file).is_err());
        fs::remove_dir_all(&root).unwrap();
    }
}
