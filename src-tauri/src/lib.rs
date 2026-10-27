use serde::{Deserialize, Serialize};
use std::fs;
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
    rolls: u32,
    sessions: u32,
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
        rolls: count_json_files(&path.join("Rolls")),
        sessions: count_json_files(&path.join("Dev Sessions")),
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

fn vault_root(state: &VaultState) -> Result<PathBuf, String> {
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    guard.clone().ok_or_else(|| "No vault selected".to_string())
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

#[tauri::command]
fn get_vault(state: State<'_, VaultState>) -> Result<Option<VaultInfo>, String> {
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    Ok(guard.as_ref().map(|root| build_info(root)))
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
    fs::write(&tmp, serialized).map_err(|e| format!("Failed to write: {}", e))?;
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Failed to finalize write: {}", e)
    })
}

#[tauri::command]
fn write_json(
    rel_path: String,
    value: serde_json::Value,
    state: State<'_, VaultState>,
) -> Result<(), String> {
    with_vault(&state, |root| write_json_at(root, &rel_path, &value))
}

#[tauri::command]
fn list_json(rel_dir: String, state: State<'_, VaultState>) -> Result<Vec<String>, String> {
    with_vault(&state, |root| {
        let dir = safe_join(root, &rel_dir)?;
        let mut names = Vec::new();
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() && path.extension().map(|e| e == "json").unwrap_or(false) {
                    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        names.push(name.to_string());
                    }
                }
            }
        }
        names.sort();
        Ok(names)
    })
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
    let mut target = trash.join(&trashed_name);
    let mut suffix = stamp;
    while target.exists() {
        target = trash.join(format!("{}-{}", trashed_name, suffix));
        suffix += 1;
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
    if let Ok(entries) = fs::read_dir(&trash) {
        for entry in entries.flatten() {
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
    }
    items.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(items)
}

#[tauri::command]
fn list_trash(state: State<'_, VaultState>) -> Result<Vec<TrashItem>, String> {
    with_vault(&state, list_trash_at)
}

fn restore_from_trash_at(root: &Path, name: &str) -> Result<(), String> {
    if name.contains('/') || name.contains('\\') || name.contains("..") {
        return Err("Invalid file name".to_string());
    }
    let src = root.join("Trash").join(name);
    if !src.is_file() {
        return Err("File not found in Trash".to_string());
    }
    let (origin, file) = match name.split_once("__") {
        Some((prefix, rest)) if TRASH_ORIGINS.contains(&prefix) => (prefix, rest.to_string()),
        _ => return Err("Cannot determine original location for this file".to_string()),
    };
    let dir = root.join(origin);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to open folder: {}", e))?;
    let mut target = dir.join(&file);
    let mut suffix = 1;
    while target.exists() {
        target = dir.join(format!("restored-{}-{}", suffix, file));
        suffix += 1;
    }
    fs::rename(&src, &target).map_err(|e| format!("Failed to restore: {}", e))
}

#[tauri::command]
fn restore_from_trash(name: String, state: State<'_, VaultState>) -> Result<(), String> {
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
        if let Ok(entries) = fs::read_dir(&trash) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() && fs::remove_file(&path).is_ok() {
                    count += 1;
                }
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

fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let mut ai = a.chars().peekable();
    let mut bi = b.chars().peekable();
    loop {
        match (ai.peek().copied(), bi.peek().copied()) {
            (None, None) => return std::cmp::Ordering::Equal,
            (None, Some(_)) => return std::cmp::Ordering::Less,
            (Some(_), None) => return std::cmp::Ordering::Greater,
            (Some(ca), Some(cb)) => {
                if ca.is_ascii_digit() && cb.is_ascii_digit() {
                    let mut na: u128 = 0;
                    let mut nb: u128 = 0;
                    while let Some(c) = ai.peek().copied() {
                        if !c.is_ascii_digit() {
                            break;
                        }
                        na = na
                            .saturating_mul(10)
                            .saturating_add((c as u8 - b'0') as u128);
                        ai.next();
                    }
                    while let Some(c) = bi.peek().copied() {
                        if !c.is_ascii_digit() {
                            break;
                        }
                        nb = nb
                            .saturating_mul(10)
                            .saturating_add((c as u8 - b'0') as u128);
                        bi.next();
                    }
                    match na.cmp(&nb) {
                        std::cmp::Ordering::Equal => continue,
                        other => return other,
                    }
                } else {
                    match ca.cmp(&cb) {
                        std::cmp::Ordering::Equal => {
                            ai.next();
                            bi.next();
                        }
                        other => return other,
                    }
                }
            }
        }
    }
}

fn list_scan_files_at(dir: &Path) -> Result<Vec<String>, String> {
    if !dir.is_dir() {
        return Err(format!("Not a directory: {}", dir.display()));
    }
    let mut files = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| format!("Failed to read folder: {}", e))?;
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let ext = p
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if matches!(
            ext.as_str(),
            "jpg"
                | "jpeg"
                | "jpe"
                | "png"
                | "tif"
                | "tiff"
                | "dng"
                | "cr2"
                | "cr3"
                | "nef"
                | "arw"
                | "raf"
                | "orf"
                | "rw2"
                | "heic"
                | "heif"
        ) {
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                files.push(name.to_string());
            }
        }
    }
    files.sort_by(|a, b| natural_cmp(a, b));
    Ok(files)
}

#[tauri::command]
fn list_scan_files(path: String) -> Result<Vec<String>, String> {
    list_scan_files_at(&PathBuf::from(&path))
}

const MAX_BACKUPS: usize = 10;
const MAX_SNAPSHOTS: usize = 100;

fn prune_backups_to(root: &Path, max: usize) -> Result<u32, String> {
    let backups = root.join(".filmlogpro").join("backups");
    let entries = match fs::read_dir(&backups) {
        Ok(entries) => entries,
        Err(_) => return Ok(0),
    };
    let mut dirs: Vec<(u128, PathBuf)> = Vec::new();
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
        dirs.push((created, path));
    }
    if dirs.len() <= max {
        return Ok(0);
    }
    dirs.sort_by_key(|dir| std::cmp::Reverse(dir.0));
    let mut removed = 0;
    for (_, path) in dirs.into_iter().skip(max) {
        fs::remove_dir_all(&path).map_err(|e| format!("Failed to prune backup: {}", e))?;
        removed += 1;
    }
    Ok(removed)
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

fn backup_vault_at(root: &Path) -> Result<String, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .map_err(|e| e.to_string())?;
    let backup_dir = root
        .join(".filmlogpro")
        .join("backups")
        .join(format!("backup-{}", stamp));
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Failed to create backup folder: {}", e))?;
    let mut total = 0;
    total += copy_json_dir(root, &backup_dir)?;
    total += copy_json_dir(&root.join("Rolls"), &backup_dir.join("Rolls"))?;
    total += copy_json_dir(&root.join("Dev Sessions"), &backup_dir.join("Dev Sessions"))?;
    if total == 0 {
        return Err("Nothing to back up — vault has no JSON files yet".to_string());
    }
    prune_backups_to(root, MAX_BACKUPS).ok();
    Ok(backup_dir.to_string_lossy().to_string())
}

#[tauri::command]
fn backup_vault(state: State<'_, VaultState>) -> Result<String, String> {
    with_vault(&state, backup_vault_at)
}

#[tauri::command]
fn copy_scans_to_vault(
    source_dir: String,
    file_names: Vec<String>,
    sub_folder: String,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    with_vault(&state, |root| {
        let src = PathBuf::from(&source_dir);
        if !src.is_dir() {
            return Err(format!("Not a directory: {}", source_dir));
        }
        let dest = safe_join(root, &format!("Scans/{}", sub_folder))?;
        fs::create_dir_all(&dest).map_err(|e| format!("Failed to create scan folder: {}", e))?;
        let mut copied = 0;
        for name in &file_names {
            if name.contains('/') || name.contains('\\') || name.contains("..") {
                return Err(format!("Invalid file name: {}", name));
            }
            let from = src.join(name);
            if !from.is_file() {
                continue;
            }
            fs::copy(&from, dest.join(name))
                .map_err(|e| format!("Failed to copy {}: {}", name, e))?;
            copied += 1;
        }
        if copied == 0 {
            return Err("No files were copied".to_string());
        }
        Ok(dest.to_string_lossy().to_string())
    })
}

#[derive(Deserialize)]
struct CropRect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

fn jpeg_end_index(data: &[u8]) -> Option<usize> {
    let mut i = 0;
    while i + 1 < data.len() {
        if data[i] == 0xFF && data[i + 1] == 0xD9 {
            return Some(i + 2);
        }
        i += 1;
    }
    None
}

fn extract_embedded_jpeg(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut best: Option<(usize, usize)> = None;
    let mut i = 0;
    while i + 1 < bytes.len() {
        if bytes[i] == 0xFF && bytes[i + 1] == 0xD8 {
            if let Some(len) = jpeg_end_index(&bytes[i + 2..]) {
                let end = i + 2 + len;
                if best.map(|(s, e)| end - i > e - s).unwrap_or(true) {
                    best = Some((i, end));
                }
                i = end;
                continue;
            }
        }
        i += 1;
    }
    best.map(|(start, end)| bytes[start..end].to_vec())
}

fn file_label(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

fn decode_image(path: &Path) -> Result<image::DynamicImage, String> {
    if let Ok(img) = image::open(path) {
        return Ok(img);
    }
    let bytes =
        fs::read(path).map_err(|e| format!("Failed to read {}: {}", file_label(path), e))?;
    let embedded = extract_embedded_jpeg(&bytes).ok_or_else(|| {
        format!(
            "Cannot decode {} (no embedded JPEG preview found)",
            file_label(path)
        )
    })?;
    image::load_from_memory(&embedded).map_err(|e| {
        format!(
            "Cannot decode embedded preview in {}: {}",
            file_label(path),
            e
        )
    })
}

const MAX_THUMBS: usize = 5000;

fn prune_thumbs_to(cache_dir: &Path, max: usize) -> Result<u32, String> {
    let entries = match fs::read_dir(cache_dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(0),
    };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let mtime = entry
            .metadata()
            .and_then(|m| m.modified())
            .unwrap_or(std::time::UNIX_EPOCH);
        files.push((mtime, path));
    }
    if files.len() <= max {
        return Ok(0);
    }
    files.sort_by_key(|file| file.0);
    let target = (max * 4) / 5;
    let remove_count = files.len().saturating_sub(target);
    let mut removed = 0;
    for (_, path) in files.into_iter().take(remove_count) {
        if fs::remove_file(&path).is_ok() {
            removed += 1;
        }
    }
    Ok(removed)
}

fn frame_thumb_at(
    root: &Path,
    path: &str,
    max_side: u32,
    rotate: i32,
    flip_h: bool,
    crop: Option<CropRect>,
) -> Result<String, String> {
    let file = PathBuf::from(path);
    if !file.is_file() {
        return Err(format!("Not a file: {}", path));
    }
    let meta = fs::metadata(&file).map_err(|e| format!("Failed to stat file: {}", e))?;
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let crop_key = crop
        .as_ref()
        .map(|c| format!("|{:.4},{:.4},{:.4},{:.4}", c.x, c.y, c.w, c.h))
        .unwrap_or_default();
    let key = format!(
        "{}|{}|{}|{}|{}|{}{}",
        path,
        meta.len(),
        mtime,
        max_side,
        rotate,
        flip_h,
        crop_key
    );
    let cache_dir = root.join(".filmlogpro").join("thumbs");
    let cache_file = cache_dir.join(format!("{}.jpg", fnv1a_hex(&key)));
    if cache_file.is_file() {
        let bytes = fs::read(&cache_file).map_err(|e| format!("Failed to read cache: {}", e))?;
        use base64::Engine as _;
        return Ok(format!(
            "data:image/jpeg;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(bytes)
        ));
    }
    let img = decode_image(&file)?;
    let rotated = match rotate {
        90 => img.rotate90(),
        180 => img.rotate180(),
        270 => img.rotate270(),
        _ => img,
    };
    let mut oriented = if flip_h { rotated.fliph() } else { rotated };
    let oriented = if let Some(c) = crop {
        let (w, h) = (oriented.width(), oriented.height());
        let cx = (c.x.clamp(0.0, 1.0) * w as f64).round() as u32;
        let cy = (c.y.clamp(0.0, 1.0) * h as f64).round() as u32;
        let cw = ((c.w.clamp(0.0, 1.0)) * w as f64).round() as u32;
        let ch = ((c.h.clamp(0.0, 1.0)) * h as f64).round() as u32;
        let cw = cw.min(w.saturating_sub(cx)).max(1);
        let ch = ch.min(h.saturating_sub(cy)).max(1);
        let sub = image::imageops::crop(&mut oriented, cx, cy, cw, ch);
        image::DynamicImage::ImageRgba8(sub.to_image())
    } else {
        oriented
    };
    let (w, h) = (oriented.width(), oriented.height());
    let scale = if w > h {
        max_side as f32 / w as f32
    } else {
        max_side as f32 / h as f32
    };
    let thumb = if scale < 1.0 {
        oriented.resize(
            ((w as f32 * scale).max(1.0)) as u32,
            ((h as f32 * scale).max(1.0)) as u32,
            image::imageops::FilterType::Triangle,
        )
    } else {
        oriented
    };
    let mut jpeg = Vec::new();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 85);
    thumb
        .to_rgb8()
        .write_with_encoder(encoder)
        .map_err(|e| format!("Failed to encode thumbnail: {}", e))?;
    fs::create_dir_all(&cache_dir).ok();
    if fs::write(&cache_file, &jpeg).is_ok() {
        prune_thumbs_to(&cache_dir, MAX_THUMBS).ok();
    }
    use base64::Engine as _;
    Ok(format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(jpeg)
    ))
}

fn bake_corrected_at(
    source_path: &str,
    dest_path: &str,
    rotate: i32,
    flip_h: bool,
    crop: Option<CropRect>,
) -> Result<(), String> {
    let src = PathBuf::from(source_path);
    if !src.is_file() {
        return Err(format!("Not a file: {}", source_path));
    }
    let dest = PathBuf::from(dest_path);
    if dest
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase() != "jpg")
        .unwrap_or(true)
    {
        return Err("Destination must be a .jpg file".to_string());
    }
    if dest.exists() && src.canonicalize().ok() == dest.canonicalize().ok() {
        return Err("Destination must differ from the source scan".to_string());
    }
    let img = decode_image(&src)?;
    let rotated = match rotate {
        90 => img.rotate90(),
        180 => img.rotate180(),
        270 => img.rotate270(),
        _ => img,
    };
    let mut oriented = if flip_h { rotated.fliph() } else { rotated };
    let oriented = if let Some(c) = crop {
        let (w, h) = (oriented.width(), oriented.height());
        let cx = (c.x.clamp(0.0, 1.0) * w as f64).round() as u32;
        let cy = (c.y.clamp(0.0, 1.0) * h as f64).round() as u32;
        let cw = ((c.w.clamp(0.0, 1.0)) * w as f64).round() as u32;
        let ch = ((c.h.clamp(0.0, 1.0)) * h as f64).round() as u32;
        let cw = cw.min(w.saturating_sub(cx)).max(1);
        let ch = ch.min(h.saturating_sub(cy)).max(1);
        let sub = image::imageops::crop(&mut oriented, cx, cy, cw, ch);
        image::DynamicImage::ImageRgba8(sub.to_image())
    } else {
        oriented
    };
    let mut jpeg = Vec::new();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 92);
    oriented
        .to_rgb8()
        .write_with_encoder(encoder)
        .map_err(|e| format!("Failed to encode: {}", e))?;
    fs::write(&dest, jpeg).map_err(|e| format!("Failed to write file: {}", e))
}

#[tauri::command]
async fn frame_thumbnail(
    path: String,
    max_side: u32,
    rotate: Option<i32>,
    flip_h: Option<bool>,
    crop: Option<CropRect>,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    let root = vault_root(&state)?;
    frame_thumb_at(
        &root,
        &path,
        max_side,
        rotate.unwrap_or(0),
        flip_h.unwrap_or(false),
        crop,
    )
}

#[tauri::command]
async fn bake_corrected(
    source_path: String,
    dest_path: String,
    rotate: Option<i32>,
    flip_h: Option<bool>,
    crop: Option<CropRect>,
) -> Result<(), String> {
    bake_corrected_at(
        &source_path,
        &dest_path,
        rotate.unwrap_or(0),
        flip_h.unwrap_or(false),
        crop,
    )
}

#[tauri::command]
fn import_bundle(path: String, state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| import_bundle_at(root, &path))
}

fn import_bundle_at(root: &Path, bundle_path: &str) -> Result<u32, String> {
    ensure_extension(&PathBuf::from(bundle_path), &["json"])?;
    backup_vault_at(root)?;
    let raw =
        fs::read_to_string(bundle_path).map_err(|e| format!("Failed to read bundle: {}", e))?;
    let bundle: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid JSON in bundle: {}", e))?;
    let gear = bundle.get("gear").ok_or("Bundle is missing gear")?;
    let chemistry = bundle
        .get("chemistry")
        .ok_or("Bundle is missing chemistry")?;
    let rolls = bundle
        .get("rolls")
        .and_then(|r| r.as_array())
        .ok_or("Bundle is missing rolls")?;
    let sessions = bundle
        .get("sessions")
        .and_then(|s| s.as_array())
        .ok_or("Bundle is missing sessions")?;

    for dir_name in ["Rolls", "Dev Sessions"] {
        let dir = root.join(dir_name);
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() && p.extension().map(|e| e == "json").unwrap_or(false) {
                    if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                        trash_file_at(root, &format!("{}/{}", dir_name, name))?;
                    }
                }
            }
        }
    }
    fs::write(
        root.join(GEAR_FILE),
        serde_json::to_string_pretty(gear).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("Failed to write gear: {}", e))?;
    fs::write(
        root.join(CHEMISTRY_FILE),
        serde_json::to_string_pretty(chemistry).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("Failed to write chemistry: {}", e))?;
    let mut count = 0;
    for roll in rolls {
        let id = roll.get("id").and_then(|i| i.as_str()).unwrap_or("");
        if id.is_empty() || id.contains('/') || id.contains('\\') || id.contains("..") {
            continue;
        }
        fs::write(
            root.join("Rolls").join(format!("{}.json", id)),
            serde_json::to_string_pretty(roll).map_err(|e| e.to_string())?,
        )
        .map_err(|e| format!("Failed to write roll: {}", e))?;
        count += 1;
    }
    for session in sessions {
        let id = session.get("id").and_then(|i| i.as_str()).unwrap_or("");
        if id.is_empty() || id.contains('/') || id.contains('\\') || id.contains("..") {
            continue;
        }
        fs::write(
            root.join("Dev Sessions").join(format!("{}.json", id)),
            serde_json::to_string_pretty(session).map_err(|e| e.to_string())?,
        )
        .map_err(|e| format!("Failed to write session: {}", e))?;
        count += 1;
    }
    Ok(count)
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
fn save_base64_file(path: String, data: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    ensure_extension(&target, &["pdf", "jpg", "jpeg", "png"])?;
    if target.parent().map(|p| !p.is_dir()).unwrap_or(true) {
        return Err(format!("Folder does not exist: {}", path));
    }
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&data)
        .map_err(|e| format!("Invalid base64 data: {}", e))?;
    fs::write(&target, bytes).map_err(|e| format!("Failed to write file: {}", e))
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
        let mut rolls = Vec::new();
        if let Ok(entries) = fs::read_dir(root.join("Rolls")) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() && p.extension().map(|e| e == "json").unwrap_or(false) {
                    if let Ok(raw) = fs::read_to_string(&p) {
                        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) {
                            rolls.push(value);
                        }
                    }
                }
            }
        }
        bundle.insert("rolls".to_string(), serde_json::Value::Array(rolls));
        let mut sessions = Vec::new();
        if let Ok(entries) = fs::read_dir(root.join("Dev Sessions")) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() && p.extension().map(|e| e == "json").unwrap_or(false) {
                    if let Ok(raw) = fs::read_to_string(&p) {
                        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) {
                            sessions.push(value);
                        }
                    }
                }
            }
        }
        bundle.insert("sessions".to_string(), serde_json::Value::Array(sessions));
        let serialized = serde_json::to_string_pretty(&serde_json::Value::Object(bundle))
            .map_err(|e| format!("Failed to serialize bundle: {}", e))?;
        fs::write(&path, serialized).map_err(|e| format!("Failed to write bundle: {}", e))
    })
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
    if let Ok(dirs) = fs::read_dir(&backups) {
        for dir in dirs.flatten() {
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
    // Snapshot the current state first so an accidental restore can itself be undone.
    backup_vault_at(root).ok();
    let mut restored = 0;
    restored += copy_json_dir(&backup, root)?;
    restored += copy_json_dir(&backup.join("Rolls"), &root.join("Rolls"))?;
    restored += copy_json_dir(&backup.join("Dev Sessions"), &root.join("Dev Sessions"))?;
    if restored == 0 {
        return Err("Backup is empty".to_string());
    }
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
            continue;
        }
        if let Some(parent) = path.parent() {
            if !parent.is_dir() {
                continue;
            }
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
            get_vault,
            read_json,
            write_json,
            list_json,
            trash_file,
            backup_vault,
            list_scan_files,
            save_text_file,
            save_base64_file,
            frame_thumbnail,
            export_bundle,
            list_trash,
            restore_from_trash,
            delete_permanent,
            empty_trash,
            list_backups,
            restore_backup,
            copy_scans_to_vault,
            write_xmp_sidecars,
            bake_corrected,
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
                    std::thread::sleep(std::time::Duration::from_millis(900));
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
        assert_eq!(info.rolls, 0);
        assert_eq!(info.sessions, 0);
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
    fn scan_filter_lists_only_images() {
        let root = temp_root("scan");
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        for name in [
            "a.tif",
            "b.JPG",
            "c.png",
            "d.txt",
            "e.xmp",
            "f.dng",
            "g.webp",
            "img10.jpg",
            "img9.jpg",
        ] {
            fs::write(dir.join(name), "x").unwrap();
        }
        let files = list_scan_files_at(&dir).unwrap();
        assert_eq!(
            files,
            vec!["a.tif", "b.JPG", "c.png", "f.dng", "img9.jpg", "img10.jpg"]
        );
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn frame_thumb_generates_caches_and_rejects_garbage() {
        let root = temp_root("thumb");
        init_vault_at(&root).unwrap();
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        let img = image::DynamicImage::new_rgb8(32, 20);
        let mut png = Vec::new();
        img.write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();
        fs::write(dir.join("f.png"), png).unwrap();
        let abs = dir.join("f.png").to_string_lossy().to_string();
        let first = frame_thumb_at(&root, &abs, 64, 0, false, None).unwrap();
        assert!(first.starts_with("data:image/jpeg;base64,"));
        let cache = root.join(".filmlogpro").join("thumbs");
        assert_eq!(fs::read_dir(&cache).unwrap().count(), 1);
        let second = frame_thumb_at(&root, &abs, 64, 0, false, None).unwrap();
        assert_eq!(first, second);
        let rotated = frame_thumb_at(&root, &abs, 64, 90, true, None).unwrap();
        assert_ne!(first, rotated);
        fs::write(dir.join("broken.tif"), b"not a real tiff").unwrap();
        assert!(frame_thumb_at(
            &root,
            &dir.join("broken.tif").to_string_lossy(),
            64,
            0,
            false,
            None
        )
        .is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn bake_corrected_writes_jpeg() {
        let root = temp_root("bake");
        init_vault_at(&root).unwrap();
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        let img = image::DynamicImage::new_rgb8(40, 30);
        let mut png = Vec::new();
        img.write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();
        fs::write(dir.join("f.png"), png).unwrap();
        let dest = dir.join("f-corrected.jpg").to_string_lossy().to_string();
        bake_corrected_at(
            &dir.join("f.png").to_string_lossy(),
            &dest,
            90,
            false,
            Some(CropRect {
                x: 0.0,
                y: 0.0,
                w: 0.5,
                h: 0.5,
            }),
        )
        .unwrap();
        let baked = image::open(&dest).unwrap();
        assert_eq!(baked.width(), 15);
        assert_eq!(baked.height(), 20);
        fs::remove_dir_all(&root).unwrap();
    }

    fn jpeg_bytes(w: u32, h: u32) -> Vec<u8> {
        let img = image::DynamicImage::new_rgb8(w, h);
        let mut out = Vec::new();
        img.write_to(
            &mut std::io::Cursor::new(&mut out),
            image::ImageFormat::Jpeg,
        )
        .unwrap();
        out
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
    fn extract_embedded_jpeg_picks_largest() {
        let small = jpeg_bytes(8, 8);
        let big = jpeg_bytes(64, 64);
        let mut blob = b"FAKEHEADER".to_vec();
        blob.extend_from_slice(&small);
        blob.extend_from_slice(b"MIDDLE");
        blob.extend_from_slice(&big);
        blob.extend_from_slice(b"TAIL");
        let found = extract_embedded_jpeg(&blob).unwrap();
        assert_eq!(found, big);
        assert_eq!(extract_embedded_jpeg(b"no jpeg here"), None);
    }

    #[test]
    fn decode_image_uses_embedded_preview() {
        let root = temp_root("rawpreview");
        init_vault_at(&root).unwrap();
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        let mut blob = b"II*\0FAKEDNG".to_vec();
        blob.extend_from_slice(&jpeg_bytes(64, 48));
        let raw = dir.join("shot.dng");
        fs::write(&raw, &blob).unwrap();
        let img = decode_image(&raw).unwrap();
        assert_eq!(img.width(), 64);
        assert_eq!(img.height(), 48);
        let thumb = frame_thumb_at(&root, &raw.to_string_lossy(), 32, 0, false, None).unwrap();
        assert!(thumb.starts_with("data:image/jpeg;base64,"));
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn thumb_cache_key_tracks_mtime() {
        let root = temp_root("thumbmtime");
        init_vault_at(&root).unwrap();
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        let img = image::DynamicImage::new_rgb8(24, 24);
        let mut png = Vec::new();
        img.write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();
        let file = dir.join("f.png");
        fs::write(&file, &png).unwrap();
        let abs = file.to_string_lossy().to_string();
        frame_thumb_at(&root, &abs, 64, 0, false, None).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(&file, &png).unwrap();
        frame_thumb_at(&root, &abs, 64, 0, false, None).unwrap();
        let cache = root.join(".filmlogpro").join("thumbs");
        assert_eq!(fs::read_dir(&cache).unwrap().count(), 2);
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
    fn prune_thumbs_removes_oldest() {
        let root = temp_root("prunethumbs");
        init_vault_at(&root).unwrap();
        let cache = root.join(".filmlogpro").join("thumbs");
        fs::create_dir_all(&cache).unwrap();
        for n in 0..20 {
            fs::write(cache.join(format!("{}.jpg", n)), "x").unwrap();
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        let removed = prune_thumbs_to(&cache, 10).unwrap();
        assert_eq!(removed, 12);
        assert_eq!(fs::read_dir(&cache).unwrap().count(), 8);
        assert!(cache.join("19.jpg").is_file());
        assert!(!cache.join("0.jpg").exists());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn import_bundle_trashes_replaced_files() {
        let root = temp_root("bundle");
        init_vault_at(&root).unwrap();
        write_json_at(&root, "Rolls/old.json", &serde_json::json!({ "id": "old" })).unwrap();
        write_json_at(
            &root,
            "Dev Sessions/olds.json",
            &serde_json::json!({ "id": "olds" }),
        )
        .unwrap();
        let bundle_path = root.join("bundle.json");
        fs::write(
            &bundle_path,
            serde_json::json!({
                "gear": { "cameras": [1] },
                "chemistry": { "filmStock": [] },
                "rolls": [{ "id": "new" }],
                "sessions": [{ "id": "news" }]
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
