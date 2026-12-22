use serde::Deserialize;
use std::fs;
use std::path::PathBuf;

use crate::vault::ensure_extension;

#[tauri::command]
pub(crate) fn save_text_file(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    ensure_extension(&target, &["csv", "json", "txt"])?;
    if target.parent().map(|p| !p.is_dir()).unwrap_or(true) {
        return Err(format!("Folder does not exist: {}", path));
    }
    fs::write(&target, contents).map_err(|e| format!("Failed to write file: {}", e))
}

#[derive(Deserialize)]
pub(crate) struct SidecarFile {
    pub(crate) path: String,
    pub(crate) contents: String,
}

#[tauri::command]
pub(crate) fn write_xmp_sidecars(files: Vec<SidecarFile>) -> Result<usize, String> {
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::test_helpers::temp_root;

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
}
