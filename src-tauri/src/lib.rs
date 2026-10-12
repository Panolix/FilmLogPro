use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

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
    let rel_trimmed = rel.trim_start_matches(['/', '\\']);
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
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, serialized).map_err(|e| format!("Failed to write: {}", e))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Failed to finalize write: {}", e))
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
    with_vault(&state, |root| list_trash_at(root))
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
    files.sort();
    Ok(files)
}

#[tauri::command]
fn list_scan_files(path: String) -> Result<Vec<String>, String> {
    list_scan_files_at(&PathBuf::from(&path))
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
    Ok(backup_dir.to_string_lossy().to_string())
}

#[tauri::command]
fn backup_vault(state: State<'_, VaultState>) -> Result<String, String> {
    with_vault(&state, |root| backup_vault_at(root))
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
    let crop_key = crop
        .as_ref()
        .map(|c| format!("|{:.4},{:.4},{:.4},{:.4}", c.x, c.y, c.w, c.h))
        .unwrap_or_default();
    let key = format!(
        "{}|{}|{}|{}|{}{}",
        path,
        meta.len(),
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
    let img = image::open(&file).map_err(|e| {
        format!(
            "Cannot decode {} (DNG/RAW files have no built-in preview yet): {}",
            file.file_name()
                .map(|n| n.to_string_lossy())
                .unwrap_or_default(),
            e
        )
    })?;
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
    fs::write(&cache_file, &jpeg).ok();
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
    let img = image::open(&src)
        .map_err(|e| format!("Cannot decode source (DNG/RAW not supported): {}", e))?;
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
fn frame_thumbnail(
    path: String,
    max_side: u32,
    rotate: Option<i32>,
    flip_h: Option<bool>,
    crop: Option<CropRect>,
    state: State<'_, VaultState>,
) -> Result<String, String> {
    with_vault(&state, |root| {
        frame_thumb_at(
            root,
            &path,
            max_side,
            rotate.unwrap_or(0),
            flip_h.unwrap_or(false),
            crop,
        )
    })
}

#[tauri::command]
fn bake_corrected(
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
    with_vault(&state, |root| {
        backup_vault_at(root)?;
        let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read bundle: {}", e))?;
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
                        fs::remove_file(&p)
                            .map_err(|e| format!("Failed to clear {}: {}", dir_name, e))?;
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
    })
}

#[tauri::command]
fn save_text_file(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if target.parent().map(|p| !p.is_dir()).unwrap_or(true) {
        return Err(format!("Folder does not exist: {}", path));
    }
    fs::write(&target, contents).map_err(|e| format!("Failed to write file: {}", e))
}

#[tauri::command]
fn save_base64_file(path: String, data: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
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
            serde_json::Value::String("0.1.0".to_string()),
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
    entries.sort_by(|a, b| b.created_ms.cmp(&a.created_ms));
    Ok(entries)
}

#[tauri::command]
fn list_backups(state: State<'_, VaultState>) -> Result<Vec<BackupEntry>, String> {
    with_vault(&state, |root| list_backups_at(root))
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

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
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
            frame_thumbnail,
            bake_corrected,
            import_bundle
        ])
        .run(tauri::generate_context!())
        .expect("error while running FilmLogPro");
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
    fn scan_filter_lists_only_images() {
        let root = temp_root("scan");
        let dir = root.join("scans");
        fs::create_dir_all(&dir).unwrap();
        for name in [
            "a.tif", "b.JPG", "c.png", "d.txt", "e.xmp", "f.dng", "g.webp",
        ] {
            fs::write(dir.join(name), "x").unwrap();
        }
        let files = list_scan_files_at(&dir).unwrap();
        assert_eq!(files, vec!["a.tif", "b.JPG", "c.png", "f.dng"]);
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
}
