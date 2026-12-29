//! Exports in Downloads and dated backups.

use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::files::{app_data_dir, chosen_folder, replace_file, safe_filename, text, user_path};
use crate::vault;

const UNNAMED: &str = "twice-export.b64";

/// Write an export in Downloads, or in the app's folder when there is none.
/// Returns its path.
fn save_export(app: &AppHandle, filename: &str, content: &[u8]) -> Result<String, String> {
    let dir = match app.path().download_dir() {
        Ok(dir) => dir,
        Err(_) => app_data_dir(app)?.join("exports"),
    };
    fs::create_dir_all(&dir).map_err(|e| format!("create export folder: {e}"))?;
    let path = dir.join(safe_filename(filename, UNNAMED));
    replace_file(&path, content).map_err(|e| format!("write export: {e}"))?;
    Ok(text(&path))
}

#[tauri::command]
pub fn save_export_file(app: AppHandle, filename: &str, content: &str) -> Result<String, String> {
    save_export(&app, filename, content.as_bytes())
}

/// Like `save_export_file`, for files that are not text.
#[tauri::command]
pub fn save_export_bytes(app: AppHandle, filename: &str, content: Vec<u8>) -> Result<String, String> {
    save_export(&app, filename, &content)
}

/// Where the backups of a vault go when no folder was chosen.
fn own_folder(app: &AppHandle, workspace_id: &str) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("backups").join(vault::folder_name(workspace_id)))
}

/// Whether a dated backup is encrypted, from its name; `None` when the file is
/// something else. Other files in a chosen folder are never touched.
fn is_encrypted_backup(name: &str, prefix: &str) -> Option<bool> {
    if !name.starts_with(prefix) {
        None
    } else if name.ends_with(".twiceenc.json") || name.ends_with(".mtcoenc.json") {
        Some(true)
    } else if name.ends_with(".b64") {
        Some(false)
    } else {
        None
    }
}

/// The dated backups in a folder, with whether each one is encrypted.
fn backups_in(dir: &Path, prefix: &str) -> Vec<(PathBuf, bool)> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_file())
        .filter_map(|path| {
            let encrypted = is_encrypted_backup(path.file_name()?.to_str()?, prefix)?;
            Some((path, encrypted))
        })
        .collect()
}

/// Write a backup and keep only the newest `keep` of that vault. Without a
/// `folder` it goes in the app's own. Returns its path.
#[tauri::command]
pub fn save_backup_file(
    app: AppHandle,
    workspace_id: &str,
    filename: &str,
    content: &str,
    folder: &str,
    prefix: &str,
    keep: usize,
) -> Result<String, String> {
    let dir = if folder.trim().is_empty() {
        let dir = own_folder(&app, workspace_id)?;
        fs::create_dir_all(&dir).map_err(|e| format!("create backup folder: {e}"))?;
        dir
    } else {
        chosen_folder(folder)?
    };
    let path = dir.join(safe_filename(filename, UNNAMED));
    replace_file(&path, content.as_bytes()).map_err(|e| format!("write backup: {e}"))?;

    let mut copies = backups_in(&dir, &safe_filename(prefix, UNNAMED));
    // The names carry the date: newest first.
    copies.sort_by(|a, b| b.cmp(a));
    for (old, _) in copies.into_iter().skip(keep.max(1)) {
        let _ = fs::remove_file(old);
    }
    Ok(text(&path))
}

/// List (or delete) the dated backups of a vault that are encrypted (or
/// readable), in the app's folder and in the chosen one, except `keep_path`.
/// The live backup has another name and is not touched.
#[tauri::command(async)]
pub fn vault_backups(
    app: AppHandle,
    workspace_id: &str,
    folder: &str,
    prefix: &str,
    encrypted: bool,
    keep_path: &str,
    remove: bool,
) -> Result<Vec<String>, String> {
    let prefix = safe_filename(prefix, UNNAMED);
    let mut dirs = vec![own_folder(&app, workspace_id)?];
    if !folder.trim().is_empty() && !dirs.contains(&user_path(folder)) {
        dirs.push(user_path(folder));
    }
    let mut found = Vec::new();
    for (path, is_encrypted) in dirs.iter().flat_map(|dir| backups_in(dir, &prefix)) {
        if is_encrypted != encrypted || path == Path::new(keep_path) {
            continue;
        }
        if remove {
            fs::remove_file(&path).map_err(|e| format!("delete backup {}: {e}", path.display()))?;
        }
        found.push(text(&path));
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::empty_folder;

    #[test]
    fn backups_are_matched_by_vault_and_encryption() {
        let dir = empty_folder("copies");
        for name in ["v-1.b64", "v-2.twiceenc.json", "v-3.mtcoenc.json", "other-1.b64", "v-note.txt"] {
            fs::write(dir.join(name), "x").unwrap();
        }
        let mut found = backups_in(&dir, "v-");
        found.sort();
        assert_eq!(
            found,
            [
                (dir.join("v-1.b64"), false),
                (dir.join("v-2.twiceenc.json"), true),
                (dir.join("v-3.mtcoenc.json"), true),
            ]
        );
    }
}
