use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{Emitter, Manager, State};

const VAULT_DIRS: &[&str] = &["Rolls", "Dev Sessions", "Exports", "Trash", ".filmlogpro"];
const GEAR_FILE: &str = "gear.json";
const CHEMISTRY_FILE: &str = "chemistry.json";

#[derive(Default)]
pub struct VaultState(Mutex<Option<PathBuf>>);

#[derive(Serialize)]
pub struct VaultInfo {
    path: String,
}

fn count_json_files(dir: &Path) -> u32 {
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

fn safe_join(root: &Path, rel: &str) -> Result<PathBuf, String> {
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

fn with_vault<F, T>(state: &VaultState, f: F) -> Result<T, String>
where
    F: FnOnce(&Path) -> Result<T, String>,
{
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    match guard.as_ref() {
        Some(root) => f(root),
        None => Err("No vault selected".to_string()),
    }
}

fn init_vault_at(root: &Path) -> Result<VaultInfo, String> {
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
fn init_vault(path: String, state: State<'_, VaultState>) -> Result<VaultInfo, String> {
    let root = PathBuf::from(&path);
    let info = init_vault_at(&root)?;
    *state.0.lock().map_err(|e| e.to_string())? = Some(root);
    Ok(info)
}

fn read_json_at(root: &Path, rel_path: &str) -> Result<serde_json::Value, String> {
    let path = safe_join(root, rel_path)?;
    let raw =
        fs::read_to_string(&path).map_err(|e| format!("Failed to read {}: {}", rel_path, e))?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid JSON in {}: {}", rel_path, e))
}

#[tauri::command]
fn read_json(rel_path: String, state: State<'_, VaultState>) -> Result<serde_json::Value, String> {
    with_vault(&state, |root| read_json_at(root, &rel_path))
}

fn write_json_at(root: &Path, rel_path: &str, value: &serde_json::Value) -> Result<(), String> {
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
fn write_json(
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
fn list_json(rel_dir: String, state: State<'_, VaultState>) -> Result<Vec<String>, String> {
    with_vault(&state, |root| list_json_at(root, &rel_dir))
}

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

fn trash_file_at(root: &Path, rel_path: &str) -> Result<(), String> {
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
fn trash_file(rel_path: String, state: State<'_, VaultState>) -> Result<(), String> {
    with_vault(&state, |root| trash_file_at(root, &rel_path))
}

#[derive(Serialize)]
struct TrashItem {
    name: String,
    origin: Option<String>,
}

const TRASH_ORIGINS: [&str; 3] = ["Rolls", "Dev Sessions", "Exports"];

fn list_trash_at(root: &Path) -> Result<Vec<TrashItem>, String> {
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
fn list_trash(state: State<'_, VaultState>) -> Result<Vec<TrashItem>, String> {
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
fn restore_from_trash(name: String, state: State<'_, VaultState>) -> Result<String, String> {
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
fn delete_permanent(name: String, state: State<'_, VaultState>) -> Result<(), String> {
    with_vault(&state, |root| delete_permanent_at(root, &name))
}

#[tauri::command]
fn empty_trash(state: State<'_, VaultState>) -> Result<u32, String> {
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

fn copy_json_dir(src_dir: &Path, dest_dir: &Path) -> Result<u32, String> {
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
const MAX_SNAPSHOTS: usize = 100;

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

fn prune_snapshots_to(root: &Path, max: usize) -> Result<u32, String> {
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

fn backup_vault_at(root: &Path) -> Result<String, String> {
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
fn backup_vault(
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

#[tauri::command]
fn import_bundle(path: String, state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| import_bundle_at(root, &path))
}

fn valid_vault_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn require_object_array<'a>(
    value: &'a serde_json::Value,
    field: &str,
    context: &str,
) -> Result<&'a Vec<serde_json::Value>, String> {
    value
        .get(field)
        .and_then(|v| v.as_array())
        .ok_or_else(|| format!("{} must contain an array named {}", context, field))
}

fn validate_gear(value: &serde_json::Value) -> Result<(), String> {
    if !value.is_object() {
        return Err("gear must be an object".to_string());
    }
    for field in ["cameras", "lenses", "maintenance"] {
        require_object_array(value, field, "gear")?;
    }
    Ok(())
}

fn validate_chemistry(value: &serde_json::Value) -> Result<(), String> {
    if !value.is_object() {
        return Err("chemistry must be an object".to_string());
    }
    for field in ["filmStock", "chemistry", "shoppingList"] {
        require_object_array(value, field, "chemistry")?;
    }
    Ok(())
}

fn require_string(value: &serde_json::Value, field: &str, context: &str) -> Result<(), String> {
    if value.get(field).and_then(|v| v.as_str()).is_some() {
        Ok(())
    } else {
        Err(format!("{} is missing a valid {}", context, field))
    }
}

fn require_bool(value: &serde_json::Value, field: &str, context: &str) -> Result<(), String> {
    if value.get(field).and_then(|v| v.as_bool()).is_some() {
        Ok(())
    } else {
        Err(format!("{} is missing a valid {}", context, field))
    }
}

fn require_number(value: &serde_json::Value, field: &str, context: &str) -> Result<(), String> {
    let valid = value
        .get(field)
        .and_then(|v| v.as_f64())
        .map(|n| n.is_finite())
        .unwrap_or(false);
    if valid {
        Ok(())
    } else {
        Err(format!("{} is missing a valid {}", context, field))
    }
}

fn validate_roll(roll: &serde_json::Value) -> Result<String, String> {
    let obj = roll
        .as_object()
        .ok_or_else(|| "Each roll must be an object".to_string())?;
    let id = obj
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Roll is missing id".to_string())?;
    if !valid_vault_id(id) {
        return Err(format!("Invalid roll id: {}", id));
    }
    let context = format!("Roll {}", id);
    require_number(roll, "number", &context)?;
    require_number(roll, "ei", &context)?;
    require_number(roll, "pushStops", &context)?;
    for field in ["stockRef", "stockName", "format", "dateLoaded", "status"] {
        require_string(roll, field, &context)?;
    }
    let status = roll["status"].as_str().unwrap_or_default();
    if !["loaded", "shot", "developed", "scanned", "archived"].contains(&status) {
        return Err(format!("{} has an invalid status", context));
    }
    if let Some(expiry) = roll.get("expiry") {
        if expiry.as_str().is_none() {
            return Err(format!("{} has an invalid expiry", context));
        }
    }
    if let Some(storage) = roll.get("storage") {
        let storage = storage.as_str().unwrap_or_default();
        if !["freezer", "fridge", "shelf"].contains(&storage) {
            return Err(format!("{} has an invalid storage", context));
        }
    }
    if let Some(capacity) = roll.get("capacity") {
        let valid = capacity
            .as_f64()
            .map(|n| n.is_finite() && n > 0.0)
            .unwrap_or(false);
        if !valid {
            return Err(format!("{} has an invalid capacity", context));
        }
    }
    let frames = require_object_array(roll, "frames", &context)?;
    for (index, frame) in frames.iter().enumerate() {
        let frame_context = format!("{} frame {}", context, index);
        if !frame.is_object() {
            return Err(format!("{} must be an object", frame_context));
        }
        require_number(frame, "index", &frame_context)?;
        require_number(frame, "rating", &frame_context)?;
        require_bool(frame, "keeper", &frame_context)?;
        let tags = require_object_array(frame, "tags", &frame_context)?;
        if tags.iter().any(|tag| tag.as_str().is_none()) {
            return Err(format!("{} has an invalid tags entry", frame_context));
        }
    }
    Ok(id.to_string())
}

fn validate_session(session: &serde_json::Value) -> Result<String, String> {
    let obj = session
        .as_object()
        .ok_or_else(|| "Each session must be an object".to_string())?;
    let id = obj
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Session is missing id".to_string())?;
    if !valid_vault_id(id) {
        return Err(format!("Invalid session id: {}", id));
    }
    let context = format!("Session {}", id);
    for field in ["date", "kind", "developer"] {
        require_string(session, field, &context)?;
    }
    let kind = session["kind"].as_str().unwrap_or_default();
    if kind != "self" && kind != "lab" {
        return Err(format!("{} has an invalid kind", context));
    }
    if let Some(cost) = session.get("cost") {
        let valid = cost
            .as_f64()
            .map(|n| n.is_finite() && n >= 0.0)
            .unwrap_or(false);
        if !valid {
            return Err(format!("{} has an invalid cost", context));
        }
    }
    let rolls = require_object_array(session, "rolls", &context)?;
    if rolls.iter().any(|entry| entry.as_str().is_none()) {
        return Err(format!("{} has an invalid rolls entry", context));
    }
    let results = require_object_array(session, "results", &context)?;
    for (index, result) in results.iter().enumerate() {
        let result_context = format!("{} result {}", context, index);
        if !result.is_object() {
            return Err(format!("{} must be an object", result_context));
        }
        require_string(result, "rollId", &result_context)?;
        require_string(result, "verdict", &result_context)?;
    }
    Ok(id.to_string())
}

fn clear_json_files(dir: &Path) {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
                let _ = fs::remove_file(path);
            }
        }
    }
}

fn rollback_from_snapshot(root: &Path, snapshot: &Path) {
    clear_json_files(&root.join("Rolls"));
    clear_json_files(&root.join("Dev Sessions"));
    let _ = copy_json_dir(snapshot, root);
    let _ = copy_json_dir(&snapshot.join("Rolls"), &root.join("Rolls"));
    let _ = copy_json_dir(&snapshot.join("Dev Sessions"), &root.join("Dev Sessions"));
}

fn import_bundle_at(root: &Path, bundle_path: &str) -> Result<u32, String> {
    ensure_extension(&PathBuf::from(bundle_path), &["json"])?;
    let raw =
        fs::read_to_string(bundle_path).map_err(|e| format!("Failed to read bundle: {}", e))?;
    let bundle: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid JSON in bundle: {}", e))?;
    if !bundle.is_object() {
        return Err("Bundle must be a JSON object".to_string());
    }
    let gear = bundle.get("gear").ok_or("Bundle is missing gear")?;
    validate_gear(gear)?;
    let chemistry = bundle
        .get("chemistry")
        .ok_or("Bundle is missing chemistry")?;
    validate_chemistry(chemistry)?;
    let rolls = bundle
        .get("rolls")
        .and_then(|r| r.as_array())
        .ok_or("Bundle is missing rolls")?;
    let sessions = bundle
        .get("sessions")
        .and_then(|s| s.as_array())
        .ok_or("Bundle is missing sessions")?;

    let mut roll_ids: HashSet<String> = HashSet::new();
    for roll in rolls {
        let id = validate_roll(roll)?;
        if !roll_ids.insert(id.clone()) {
            return Err(format!("Bundle contains duplicate roll id: {}", id));
        }
    }
    let mut session_ids: HashSet<String> = HashSet::new();
    for session in sessions {
        let id = validate_session(session)?;
        if !session_ids.insert(id.clone()) {
            return Err(format!("Bundle contains duplicate session id: {}", id));
        }
    }

    let json_count = count_json_files(root)
        + count_json_files(&root.join("Rolls"))
        + count_json_files(&root.join("Dev Sessions"));
    let snapshot = if json_count > 0 {
        Some(PathBuf::from(backup_vault_at(root)?))
    } else {
        None
    };

    let apply = || -> Result<u32, String> {
        for dir_name in ["Rolls", "Dev Sessions"] {
            let dir = root.join(dir_name);
            let entries = match fs::read_dir(&dir) {
                Ok(entries) => entries,
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
                Err(e) => return Err(format!("Failed to read {}: {}", dir_name, e)),
            };
            for entry in entries {
                let entry = entry.map_err(|e| format!("Failed to read {}: {}", dir_name, e))?;
                let p = entry.path();
                if p.is_file() && p.extension().map(|e| e == "json").unwrap_or(false) {
                    if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                        trash_file_at(root, &format!("{}/{}", dir_name, name))?;
                    }
                }
            }
        }
        write_json_at(root, GEAR_FILE, gear).map_err(|e| format!("Failed to write gear: {}", e))?;
        write_json_at(root, CHEMISTRY_FILE, chemistry)
            .map_err(|e| format!("Failed to write chemistry: {}", e))?;
        let mut count = 0;
        for roll in rolls {
            let id = roll["id"].as_str().unwrap_or_default();
            write_json_at(root, &format!("Rolls/{}.json", id), roll)
                .map_err(|e| format!("Failed to write roll: {}", e))?;
            count += 1;
        }
        for session in sessions {
            let id = session["id"].as_str().unwrap_or_default();
            write_json_at(root, &format!("Dev Sessions/{}.json", id), session)
                .map_err(|e| format!("Failed to write session: {}", e))?;
            count += 1;
        }
        Ok(count)
    };

    match apply() {
        Ok(count) => Ok(count),
        Err(error) => {
            if let Some(snapshot) = snapshot.as_deref() {
                rollback_from_snapshot(root, snapshot);
            }
            Err(error)
        }
    }
}

fn ensure_extension(path: &Path, allowed: &[&str]) -> Result<(), String> {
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

#[tauri::command]
fn save_text_file(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    ensure_extension(&target, &["csv", "json", "txt"])?;
    if target.parent().map(|p| !p.is_dir()).unwrap_or(true) {
        return Err(format!("Folder does not exist: {}", path));
    }
    fs::write(&target, contents).map_err(|e| format!("Failed to write file: {}", e))
}

#[tauri::command]
fn export_bundle(path: String, state: State<'_, VaultState>) -> Result<(), String> {
    ensure_extension(&PathBuf::from(&path), &["json"])?;
    with_vault(&state, |root| {
        let mut bundle = serde_json::Map::new();
        bundle.insert(
            "exportedAt".to_string(),
            serde_json::Value::String(
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_millis().to_string())
                    .unwrap_or_default(),
            ),
        );
        bundle.insert(
            "version".to_string(),
            serde_json::Value::String(env!("CARGO_PKG_VERSION").to_string()),
        );
        bundle.insert("schemaVersion".to_string(), serde_json::Value::from(1));
        for rel in [GEAR_FILE, CHEMISTRY_FILE] {
            let p = root.join(rel);
            if p.exists() {
                let raw =
                    fs::read_to_string(&p).map_err(|e| format!("Failed to read {}: {}", rel, e))?;
                let value: serde_json::Value = serde_json::from_str(&raw)
                    .map_err(|e| format!("Invalid JSON in {}: {}", rel, e))?;
                bundle.insert(rel.trim_end_matches(".json").to_string(), value);
            }
        }
        let rolls = read_json_dir_values(&root.join("Rolls"), "Rolls")?;
        bundle.insert("rolls".to_string(), serde_json::Value::Array(rolls));
        let sessions = read_json_dir_values(&root.join("Dev Sessions"), "Dev Sessions")?;
        bundle.insert("sessions".to_string(), serde_json::Value::Array(sessions));
        let serialized = serde_json::to_string_pretty(&serde_json::Value::Object(bundle))
            .map_err(|e| format!("Failed to serialize bundle: {}", e))?;
        fs::write(&path, serialized).map_err(|e| format!("Failed to write bundle: {}", e))
    })
}

fn read_json_dir_values(dir: &Path, label: &str) -> Result<Vec<serde_json::Value>, String> {
    let mut values = Vec::new();
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(values),
        Err(e) => return Err(format!("Failed to read {}: {}", label, e)),
    };
    let mut paths: Vec<PathBuf> = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read {}: {}", label, e))?;
        let path = entry.path();
        if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
            paths.push(path);
        }
    }
    paths.sort();
    for path in paths {
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "file".to_string());
        let raw = fs::read_to_string(&path)
            .map_err(|e| format!("Failed to read {}/{}: {}", label, name, e))?;
        let value: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| format!("Invalid JSON in {}/{}: {}", label, name, e))?;
        values.push(value);
    }
    Ok(values)
}

#[derive(Serialize)]
struct BackupEntry {
    name: String,
    created_ms: u128,
    files: u32,
}

fn list_backups_at(root: &Path) -> Result<Vec<BackupEntry>, String> {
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
fn list_backups(state: State<'_, VaultState>) -> Result<Vec<BackupEntry>, String> {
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
fn restore_backup(name: String, state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| restore_backup_at(root, &name))
}

#[derive(Deserialize)]
struct SidecarFile {
    path: String,
    contents: String,
}

#[tauri::command]
fn write_xmp_sidecars(files: Vec<SidecarFile>) -> Result<usize, String> {
    let mut count = 0;
    for file in files {
        let path = PathBuf::from(&file.path);
        let is_xmp = path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase() == "xmp")
            .unwrap_or(false);
        if !is_xmp {
            return Err(format!("Unsupported sidecar file type: {}", file.path));
        }
        let parent_ok = path.parent().map(|parent| parent.is_dir()).unwrap_or(false);
        if !parent_ok {
            return Err(format!("Folder does not exist for sidecar: {}", file.path));
        }
        fs::write(&path, &file.contents)
            .map_err(|e| format!("Failed to write sidecar {}: {}", file.path, e))?;
        count += 1;
    }
    Ok(count)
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
fn quarantine_file(rel_path: String, state: State<'_, VaultState>) -> Result<String, String> {
    with_vault(&state, |root| quarantine_file_at(root, &rel_path))
}

static EXIT_FLUSHED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn finish_exit(app: tauri::AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .manage(VaultState::default())
        .invoke_handler(tauri::generate_handler![
            init_vault,
            read_json,
            write_json,
            list_json,
            trash_file,
            backup_vault,
            save_text_file,
            export_bundle,
            list_trash,
            restore_from_trash,
            delete_permanent,
            empty_trash,
            list_backups,
            restore_backup,
            write_xmp_sidecars,
            import_bundle,
            quarantine_file,
            finish_exit
        ])
        .build(tauri::generate_context!())
        .expect("error while building FilmLogPro")
        .run(|app_handle, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app_handle.webview_windows().is_empty() {
                    return;
                }
                if EXIT_FLUSHED.swap(true, Ordering::SeqCst) {
                    return;
                }
                api.prevent_exit();
                let _ = app_handle.emit("filmlogpro://flush-before-exit", ());
                let app = app_handle.clone();
                std::thread::spawn(move || {
                    // Give the webview time to flush queued writes and call
                    // finish_exit; this is only a safety net for a hung UI.
                    std::thread::sleep(std::time::Duration::from_millis(5000));
                    app.exit(0);
                });
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_root(tag: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("filmlogpro-test-{}-{}", tag, uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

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
    fn list_json_reports_read_errors() {
        let root = temp_root("listerr");
        init_vault_at(&root).unwrap();
        fs::remove_dir_all(root.join("Rolls")).unwrap();
        assert!(list_json_at(&root, "Rolls").is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn write_xmp_sidecars_reports_missing_folder() {
        let root = temp_root("xmp");
        let missing = root.join("missing").join("frame.xmp");
        let result = write_xmp_sidecars(vec![SidecarFile {
            path: missing.to_string_lossy().to_string(),
            contents: "<x/>".to_string(),
        }]);
        assert!(result.is_err());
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
    fn import_bundle_works_with_empty_vault() {
        let root = temp_root("bundleempty");
        fs::create_dir_all(root.join("Rolls")).unwrap();
        fs::create_dir_all(root.join("Dev Sessions")).unwrap();
        let bundle_path = root.join("bundle.json");
        fs::write(
            &bundle_path,
            serde_json::json!({
                "gear": { "cameras": [], "lenses": [], "maintenance": [] },
                "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
                "rolls": [],
                "sessions": []
            })
            .to_string(),
        )
        .unwrap();
        let count = import_bundle_at(&root, &bundle_path.to_string_lossy()).unwrap();
        assert_eq!(count, 0);
        assert!(root.join(GEAR_FILE).is_file());
        assert!(root.join(CHEMISTRY_FILE).is_file());
        fs::remove_dir_all(&root).unwrap();
    }

    fn sample_roll(id: &str) -> serde_json::Value {
        serde_json::json!({
            "id": id,
            "number": 7,
            "stockRef": "portra400",
            "stockName": "Kodak Portra 400",
            "ei": 400,
            "format": "135",
            "dateLoaded": "2026-01-01",
            "status": "loaded",
            "pushStops": 0,
            "frames": [
                { "index": 1, "rating": 0, "keeper": false, "tags": [] }
            ]
        })
    }

    fn sample_session(id: &str, roll_id: &str) -> serde_json::Value {
        serde_json::json!({
            "id": id,
            "date": "2026-01-02",
            "kind": "self",
            "developer": "D-76",
            "rolls": [roll_id],
            "results": [{ "rollId": roll_id, "verdict": "spot-on" }]
        })
    }

    #[test]
    fn import_bundle_validates_before_backup() {
        let root = temp_root("bundleinvalid");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/r1.json", &sample_roll("r1")).unwrap();
        let bad_path = root.join("bad.json");

        fs::write(&bad_path, "{ not json").unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());
        assert!(list_backups_at(&root).unwrap().is_empty());
        assert!(root.join("Rolls").join("r1.json").is_file());

        fs::write(&bad_path, r#"{"gear": {}}"#).unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());
        assert!(list_backups_at(&root).unwrap().is_empty());
        assert!(root.join("Rolls").join("r1.json").is_file());

        // Structurally invalid gear / roll entries are rejected before any backup or trash.
        let invalid_gear = serde_json::json!({
            "gear": {},
            "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
            "rolls": [],
            "sessions": []
        });
        fs::write(&bad_path, invalid_gear.to_string()).unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());

        let invalid_roll = serde_json::json!({
            "gear": { "cameras": [], "lenses": [], "maintenance": [] },
            "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
            "rolls": [{ "id": "new" }],
            "sessions": []
        });
        fs::write(&bad_path, invalid_roll.to_string()).unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());

        let duplicate_roll = serde_json::json!({
            "gear": { "cameras": [], "lenses": [], "maintenance": [] },
            "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
            "rolls": [sample_roll("dup"), sample_roll("dup")],
            "sessions": []
        });
        fs::write(&bad_path, duplicate_roll.to_string()).unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());

        let traversal_id = serde_json::json!({
            "gear": { "cameras": [], "lenses": [], "maintenance": [] },
            "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
            "rolls": [sample_roll("../evil")],
            "sessions": []
        });
        fs::write(&bad_path, traversal_id.to_string()).unwrap();
        assert!(import_bundle_at(&root, &bad_path.to_string_lossy()).is_err());

        assert!(list_backups_at(&root).unwrap().is_empty());
        assert!(root.join("Rolls").join("r1.json").is_file());
        assert!(list_trash_at(&root).unwrap().is_empty());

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

    #[test]
    fn import_bundle_validates_optional_roll_and_session_fields() {
        let root = temp_root("bundleopt");
        init_vault_at(&root).unwrap();
        let bundle_path = root.join("bundle.json");
        let base = || {
            serde_json::json!({
                "gear": { "cameras": [], "lenses": [], "maintenance": [] },
                "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
                "rolls": [],
                "sessions": []
            })
        };

        let mut valid = base();
        let mut roll = sample_roll("r1");
        roll["expiry"] = serde_json::json!("2027-04-30");
        roll["storage"] = serde_json::json!("freezer");
        roll["capacity"] = serde_json::json!(36);
        let mut session = sample_session("s1", "r1");
        session["cost"] = serde_json::json!(12.5);
        valid["rolls"] = serde_json::json!([roll]);
        valid["sessions"] = serde_json::json!([session]);
        fs::write(&bundle_path, valid.to_string()).unwrap();
        assert_eq!(
            import_bundle_at(&root, &bundle_path.to_string_lossy()).unwrap(),
            2
        );
        assert!(root.join("Rolls").join("r1.json").is_file());
        assert!(root.join("Dev Sessions").join("s1.json").is_file());

        for (field, value) in [
            ("storage", serde_json::json!("oven")),
            ("capacity", serde_json::json!(0)),
            ("expiry", serde_json::json!(20270430)),
        ] {
            let mut bad = base();
            let mut roll = sample_roll("r2");
            roll[field] = value;
            bad["rolls"] = serde_json::json!([roll]);
            fs::write(&bundle_path, bad.to_string()).unwrap();
            assert!(import_bundle_at(&root, &bundle_path.to_string_lossy()).is_err());
        }

        let mut bad_session = base();
        let mut session = sample_session("s2", "r1");
        session["cost"] = serde_json::json!(-1);
        bad_session["sessions"] = serde_json::json!([session]);
        fs::write(&bundle_path, bad_session.to_string()).unwrap();
        assert!(import_bundle_at(&root, &bundle_path.to_string_lossy()).is_err());

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn import_bundle_trashes_replaced_files() {
        let root = temp_root("bundle");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/old.json", &sample_roll("old")).unwrap();
        write_json_at(
            &root,
            "Dev Sessions/olds.json",
            &sample_session("olds", "old"),
        )
        .unwrap();
        let bundle_path = root.join("bundle.json");
        fs::write(
            &bundle_path,
            serde_json::json!({
                "gear": { "cameras": [1], "lenses": [], "maintenance": [] },
                "chemistry": { "filmStock": [], "chemistry": [], "shoppingList": [] },
                "rolls": [sample_roll("new")],
                "sessions": [sample_session("news", "new")]
            })
            .to_string(),
        )
        .unwrap();
        let count = import_bundle_at(&root, &bundle_path.to_string_lossy()).unwrap();
        assert_eq!(count, 2);
        assert!(root.join("Rolls").join("new.json").is_file());
        assert!(!root.join("Rolls").join("old.json").exists());
        assert!(root.join("Dev Sessions").join("news.json").is_file());
        let trash = list_trash_at(&root).unwrap();
        let names: Vec<&str> = trash.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Rolls__old.json"));
        assert!(names.contains(&"Dev Sessions__olds.json"));
        assert!(!list_backups_at(&root).unwrap().is_empty());
        fs::remove_dir_all(&root).unwrap();
    }
}
