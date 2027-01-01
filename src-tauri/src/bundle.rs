use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::State;

use crate::backup::{backup_vault_at, copy_json_dir};
use crate::trash::trash_file_at;
use crate::vault::{
    count_json_files, ensure_extension, with_vault, write_json_at, VaultState, CHEMISTRY_FILE,
    GEAR_FILE,
};

#[tauri::command]
pub(crate) fn import_bundle(path: String, state: State<'_, VaultState>) -> Result<u32, String> {
    with_vault(&state, |root| import_bundle_at(root, &path))
}

fn valid_vault_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

const STORAGE_VALUES: [&str; 3] = ["freezer", "fridge", "shelf"];
const CHEMISTRY_KINDS: [&str; 6] = ["bw-dev", "color-kit", "fixer", "wetting", "stop", "other"];
const MAINTENANCE_KINDS: [&str; 6] = [
    "cla",
    "light-seals",
    "shutter-test",
    "battery",
    "repair",
    "other",
];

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

fn require_string(value: &serde_json::Value, field: &str, context: &str) -> Result<(), String> {
    if value.get(field).and_then(|v| v.as_str()).is_some() {
        Ok(())
    } else {
        Err(format!("{} is missing a valid {}", context, field))
    }
}

fn require_non_empty_string(
    value: &serde_json::Value,
    field: &str,
    context: &str,
) -> Result<(), String> {
    match value.get(field).and_then(|v| v.as_str()) {
        Some(text) if !text.trim().is_empty() => Ok(()),
        _ => Err(format!("{} is missing a valid {}", context, field)),
    }
}

fn require_optional_string(
    value: &serde_json::Value,
    field: &str,
    context: &str,
) -> Result<(), String> {
    match value.get(field) {
        None => Ok(()),
        Some(v) if v.is_string() => Ok(()),
        Some(_) => Err(format!("{} has an invalid {}", context, field)),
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

fn require_non_negative_number(
    value: &serde_json::Value,
    field: &str,
    context: &str,
) -> Result<(), String> {
    let valid = value
        .get(field)
        .and_then(|v| v.as_f64())
        .map(|n| n.is_finite() && n >= 0.0)
        .unwrap_or(false);
    if valid {
        Ok(())
    } else {
        Err(format!("{} has an invalid {}", context, field))
    }
}

fn require_optional_non_negative_number(
    value: &serde_json::Value,
    field: &str,
    context: &str,
) -> Result<(), String> {
    match value.get(field) {
        None => Ok(()),
        Some(v)
            if v.as_f64()
                .map(|n| n.is_finite() && n >= 0.0)
                .unwrap_or(false) =>
        {
            Ok(())
        }
        Some(_) => Err(format!("{} has an invalid {}", context, field)),
    }
}

fn require_valid_id(value: &serde_json::Value, context: &str) -> Result<(), String> {
    let id = value
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("{} is missing id", context))?;
    if !valid_vault_id(id) {
        return Err(format!("Invalid id in {}: {}", context, id));
    }
    Ok(())
}

fn require_unique_id(
    value: &serde_json::Value,
    context: &str,
    seen: &mut HashSet<String>,
) -> Result<(), String> {
    require_valid_id(value, context)?;
    let id = value.get("id").and_then(|v| v.as_str()).unwrap_or_default();
    if !seen.insert(id.to_string()) {
        return Err(format!("Duplicate id in {}: {}", context, id));
    }
    Ok(())
}

fn validate_gear(value: &serde_json::Value) -> Result<(), String> {
    if !value.is_object() {
        return Err("gear must be an object".to_string());
    }
    let mut gear_ids: HashSet<String> = HashSet::new();
    let cameras = require_object_array(value, "cameras", "gear")?;
    for (index, camera) in cameras.iter().enumerate() {
        let context = format!("gear camera {}", index);
        if !camera.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_unique_id(camera, &context, &mut gear_ids)?;
        require_non_empty_string(camera, "name", &context)?;
        for field in ["brand", "format", "mount", "condition"] {
            require_string(camera, field, &context)?;
        }
        for field in ["serial", "notes"] {
            require_optional_string(camera, field, &context)?;
        }
    }
    let lenses = require_object_array(value, "lenses", "gear")?;
    for (index, lens) in lenses.iter().enumerate() {
        let context = format!("gear lens {}", index);
        if !lens.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_unique_id(lens, &context, &mut gear_ids)?;
        require_non_empty_string(lens, "designation", &context)?;
        for field in ["mount", "maxAperture", "condition"] {
            require_string(lens, field, &context)?;
        }
        for field in ["serial", "notes"] {
            require_optional_string(lens, field, &context)?;
        }
        match lens.get("attachedToCameraId") {
            None | Some(serde_json::Value::Null) => {}
            Some(v) if v.is_string() => {}
            Some(_) => return Err(format!("{} has an invalid attachedToCameraId", context)),
        }
    }
    let maintenance = require_object_array(value, "maintenance", "gear")?;
    for (index, entry) in maintenance.iter().enumerate() {
        let context = format!("gear maintenance {}", index);
        if !entry.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_unique_id(entry, &context, &mut gear_ids)?;
        require_non_empty_string(entry, "gearId", &context)?;
        require_non_empty_string(entry, "date", &context)?;
        let kind = entry
            .get("kind")
            .and_then(|v| v.as_str())
            .unwrap_or_default();
        if !MAINTENANCE_KINDS.contains(&kind) {
            return Err(format!("{} has an invalid kind", context));
        }
        require_string(entry, "details", &context)?;
    }
    Ok(())
}

fn validate_chemistry(value: &serde_json::Value) -> Result<(), String> {
    if !value.is_object() {
        return Err("chemistry must be an object".to_string());
    }
    let mut stock_refs: HashSet<String> = HashSet::new();
    let film_stock = require_object_array(value, "filmStock", "chemistry")?;
    for (index, entry) in film_stock.iter().enumerate() {
        let context = format!("chemistry filmStock {}", index);
        if !entry.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_non_empty_string(entry, "stockRef", &context)?;
        let stock_ref = entry
            .get("stockRef")
            .and_then(|v| v.as_str())
            .unwrap_or_default();
        if !stock_refs.insert(stock_ref.to_string()) {
            return Err(format!("Duplicate stockRef in {}: {}", context, stock_ref));
        }
        require_non_negative_number(entry, "rollsLeft", &context)?;
        let storage = entry
            .get("storage")
            .and_then(|v| v.as_str())
            .unwrap_or_default();
        if !STORAGE_VALUES.contains(&storage) {
            return Err(format!("{} has an invalid storage", context));
        }
        require_optional_string(entry, "expiry", &context)?;
        require_optional_non_negative_number(entry, "pricePerRoll", &context)?;
    }
    let mut chemistry_ids: HashSet<String> = HashSet::new();
    let chemistry = require_object_array(value, "chemistry", "chemistry")?;
    for (index, item) in chemistry.iter().enumerate() {
        let context = format!("chemistry item {}", index);
        if !item.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_unique_id(item, &context, &mut chemistry_ids)?;
        require_non_empty_string(item, "name", &context)?;
        let kind = item
            .get("kind")
            .and_then(|v| v.as_str())
            .unwrap_or_default();
        if !CHEMISTRY_KINDS.contains(&kind) {
            return Err(format!("{} has an invalid kind", context));
        }
        require_non_negative_number(item, "usedRolls", &context)?;
        for field in ["mixedDate", "dilution", "notes"] {
            require_optional_string(item, field, &context)?;
        }
        for field in ["capacityRolls", "pricePerRoll"] {
            require_optional_non_negative_number(item, field, &context)?;
        }
    }
    let mut shopping_ids: HashSet<String> = HashSet::new();
    let shopping = require_object_array(value, "shoppingList", "chemistry")?;
    for (index, item) in shopping.iter().enumerate() {
        let context = format!("chemistry shoppingList {}", index);
        if !item.is_object() {
            return Err(format!("{} must be an object", context));
        }
        require_unique_id(item, &context, &mut shopping_ids)?;
        require_string(item, "text", &context)?;
        require_bool(item, "done", &context)?;
    }
    Ok(())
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
    for field in [
        "cameraId",
        "lensId",
        "dateFinished",
        "scanFolder",
        "notes",
        "location",
    ] {
        require_optional_string(roll, field, &context)?;
    }
    if let Some(stock_consumed) = roll.get("stockConsumed") {
        if !stock_consumed.is_boolean() {
            return Err(format!("{} has an invalid stockConsumed", context));
        }
    }
    if let Some(dev) = roll.get("dev") {
        let dev_context = format!("{} dev", context);
        if !dev.is_object() {
            return Err(format!("{} must be an object", dev_context));
        }
        require_string(dev, "developer", &dev_context)?;
        for field in ["dilution", "time", "agitation"] {
            require_optional_string(dev, field, &dev_context)?;
        }
        match dev.get("tempC") {
            None => {}
            Some(v) if v.as_f64().map(|n| n.is_finite()).unwrap_or(false) => {}
            Some(_) => return Err(format!("{} has an invalid tempC", dev_context)),
        }
        match dev.get("sessionRef") {
            None | Some(serde_json::Value::Null) => {}
            Some(v) if v.is_string() => {}
            Some(_) => return Err(format!("{} has an invalid sessionRef", dev_context)),
        }
    }
    if let Some(lab) = roll.get("lab") {
        let lab_context = format!("{} lab", context);
        if !lab.is_object() {
            return Err(format!("{} must be an object", lab_context));
        }
        require_string(lab, "labName", &lab_context)?;
        match lab.get("cost") {
            None => {}
            Some(v) if v.as_f64().map(|n| n.is_finite()).unwrap_or(false) => {}
            Some(_) => return Err(format!("{} has an invalid cost", lab_context)),
        }
    }
    if let Some(archive) = roll.get("archive") {
        let archive_context = format!("{} archive", context);
        if !archive.is_object() {
            return Err(format!("{} must be an object", archive_context));
        }
        require_string(archive, "binder", &archive_context)?;
        require_string(archive, "page", &archive_context)?;
    }
    if let Some(exposure) = roll.get("defaultExposure") {
        let exposure_context = format!("{} defaultExposure", context);
        if !exposure.is_object() {
            return Err(format!("{} must be an object", exposure_context));
        }
        require_optional_string(exposure, "aperture", &exposure_context)?;
        require_optional_string(exposure, "shutter", &exposure_context)?;
    }
    let frames = require_object_array(roll, "frames", &context)?;
    for (index, frame) in frames.iter().enumerate() {
        let frame_context = format!("{} frame {}", context, index);
        if !frame.is_object() {
            return Err(format!("{} must be an object", frame_context));
        }
        require_number(frame, "index", &frame_context)?;
        require_number(frame, "rating", &frame_context)?;
        let rating = frame["rating"].as_f64().unwrap_or(-1.0);
        if rating.fract() != 0.0 || !(0.0..=5.0).contains(&rating) {
            return Err(format!("{} has an invalid rating", frame_context));
        }
        require_bool(frame, "keeper", &frame_context)?;
        let tags = require_object_array(frame, "tags", &frame_context)?;
        if tags.iter().any(|tag| tag.as_str().is_none()) {
            return Err(format!("{} has an invalid tags entry", frame_context));
        }
        require_optional_string(frame, "fileName", &frame_context)?;
        require_optional_string(frame, "note", &frame_context)?;
        if let Some(exposure) = frame.get("exposure") {
            let exposure_context = format!("{} exposure", frame_context);
            if !exposure.is_object() {
                return Err(format!("{} must be an object", exposure_context));
            }
            require_optional_string(exposure, "aperture", &exposure_context)?;
            require_optional_string(exposure, "shutter", &exposure_context)?;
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
    for field in ["dilution", "time", "stockTime", "agitation", "notes"] {
        require_optional_string(session, field, &context)?;
    }
    match session.get("tempC") {
        None => {}
        Some(v) if v.as_f64().map(|n| n.is_finite()).unwrap_or(false) => {}
        Some(_) => return Err(format!("{} has an invalid tempC", context)),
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

#[tauri::command]
pub(crate) fn export_bundle(path: String, state: State<'_, VaultState>) -> Result<(), String> {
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::backup::list_backups_at;
    use crate::trash::list_trash_at;
    use crate::vault::init_vault_at;
    use crate::vault::test_helpers::temp_root;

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

        for rating in [
            serde_json::json!(-1),
            serde_json::json!(6),
            serde_json::json!(2.5),
        ] {
            let mut bad = base();
            let mut roll = sample_roll("r3");
            roll["frames"][0]["rating"] = rating;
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
    fn import_bundle_rejects_malformed_gear_and_chemistry_entries() {
        let root = temp_root("bundleentries");
        init_vault_at(&root).unwrap();
        let bundle_path = root.join("bundle.json");
        let empty_chem =
            || serde_json::json!({ "filmStock": [], "chemistry": [], "shoppingList": [] });
        let empty_gear = || serde_json::json!({ "cameras": [], "lenses": [], "maintenance": [] });

        let bad_gear_entries = [
            serde_json::json!({
                "cameras": [{ "id": "c1" }],
                "lenses": [],
                "maintenance": []
            }),
            serde_json::json!({
                "cameras": [],
                "lenses": [{ "id": "l1", "designation": "50mm" }],
                "maintenance": []
            }),
            serde_json::json!({
                "cameras": [],
                "lenses": [],
                "maintenance": [{
                    "id": "m1", "gearId": "c1", "date": "2026-01-01", "kind": "oil-change", "details": ""
                }]
            }),
            serde_json::json!({
                "cameras": [
                    {
                        "id": "c1", "name": "OM-1", "brand": "Olympus", "format": "135",
                        "mount": "OM", "condition": "Good"
                    },
                    {
                        "id": "c1", "name": "OM-2", "brand": "Olympus", "format": "135",
                        "mount": "OM", "condition": "Good"
                    }
                ],
                "lenses": [],
                "maintenance": []
            }),
        ];
        for gear in bad_gear_entries {
            let bundle = serde_json::json!({
                "gear": gear,
                "chemistry": empty_chem(),
                "rolls": [],
                "sessions": []
            });
            fs::write(&bundle_path, bundle.to_string()).unwrap();
            assert!(import_bundle_at(&root, &bundle_path.to_string_lossy()).is_err());
        }

        let bad_chemistry_entries = [
            serde_json::json!({
                "filmStock": [{ "stockRef": "hp5", "rollsLeft": 1, "storage": "oven" }],
                "chemistry": [],
                "shoppingList": []
            }),
            serde_json::json!({
                "filmStock": [],
                "chemistry": [{ "id": "c1", "name": "D-76", "usedRolls": 1 }],
                "shoppingList": []
            }),
            serde_json::json!({
                "filmStock": [],
                "chemistry": [],
                "shoppingList": [{ "id": "s1", "text": "Fixer", "done": "no" }]
            }),
            serde_json::json!({
                "filmStock": [
                    { "stockRef": "hp5", "rollsLeft": 1, "storage": "fridge" },
                    { "stockRef": "hp5", "rollsLeft": 2, "storage": "fridge" }
                ],
                "chemistry": [],
                "shoppingList": []
            }),
            serde_json::json!({
                "filmStock": [],
                "chemistry": [
                    { "id": "ch1", "name": "D-76", "kind": "bw-dev", "usedRolls": 0 },
                    { "id": "ch1", "name": "D-76", "kind": "bw-dev", "usedRolls": 0 }
                ],
                "shoppingList": []
            }),
        ];
        for chemistry in bad_chemistry_entries {
            let bundle = serde_json::json!({
                "gear": empty_gear(),
                "chemistry": chemistry,
                "rolls": [],
                "sessions": []
            });
            fs::write(&bundle_path, bundle.to_string()).unwrap();
            assert!(import_bundle_at(&root, &bundle_path.to_string_lossy()).is_err());
        }

        let valid = serde_json::json!({
            "gear": {
                "cameras": [{
                    "id": "c1", "name": "OM-1", "brand": "Olympus", "format": "135",
                    "mount": "OM", "condition": "Good"
                }],
                "lenses": [],
                "maintenance": []
            },
            "chemistry": {
                "filmStock": [{ "stockRef": "hp5", "rollsLeft": 2, "storage": "fridge" }],
                "chemistry": [{ "id": "ch1", "name": "D-76", "kind": "bw-dev", "usedRolls": 0 }],
                "shoppingList": [{ "id": "s1", "text": "Fixer", "done": false }]
            },
            "rolls": [],
            "sessions": []
        });
        fs::write(&bundle_path, valid.to_string()).unwrap();
        assert_eq!(
            import_bundle_at(&root, &bundle_path.to_string_lossy()).unwrap(),
            0
        );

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
                "gear": { "cameras": [], "lenses": [], "maintenance": [] },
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
