//! Exports in Downloads and dated backups.

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::files::{
    app_data_dir, chosen_folder, create_folder_at, replace_file, replace_file_with, safe_filename,
    text, user_path,
};
use crate::{attachments, vault};

const UNNAMED: &str = "twice-export.b64";

/// Where an export goes: in Downloads, or in the app's folder when there is none.
fn export_path(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
    let dir = match app.path().download_dir() {
        Ok(dir) => dir,
        Err(_) => app_data_dir(app)?.join("exports"),
    };
    create_folder_at(Some(&dir))?;
    Ok(dir.join(safe_filename(filename, UNNAMED)))
}

/// Write an export and return its path.
fn save_export(app: &AppHandle, filename: &str, content: &[u8]) -> Result<String, String> {
    let path = export_path(app, filename)?;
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

/// Write a vault and its attachments as one file, a tar: `content` first, as the
/// file of the vault, then each attachment as it is. Returns its path.
#[tauri::command(async)]
pub fn save_vault_export(
    app: AppHandle,
    vault_id: &str,
    filename: &str,
    content: &str,
) -> Result<String, String> {
    let path = export_path(&app, filename)?;
    let files = attachments::files_of(&app, vault_id)?;
    replace_file_with(&path, |file| write_vault_export(file, content, &files))
        .map_err(|e| format!("write export: {e}"))?;
    Ok(text(&path))
}

fn write_vault_export(file: &mut File, content: &str, files: &[PathBuf]) -> io::Result<()> {
    let mut tar = tar::Builder::new(file);
    let mut header = tar::Header::new_ustar();
    header.set_size(content.len() as u64);
    header.set_mode(0o644);
    tar.append_data(&mut header, "vault", content.as_bytes())?;
    for path in files {
        let name = Path::new(attachments::FOLDER).join(path.file_name().unwrap_or_default());
        tar.append_path_with_name(path, name)?;
    }
    tar.finish()
}

/// Where the backups of a vault go when no folder was chosen.
pub fn own_folder(app: &AppHandle, vault_id: &str) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("backups").join(vault::folder_name(vault_id)))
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

/// Write a backup, with the attachments beside it, and keep only the newest `keep`
/// of that vault. Without a `folder` it goes in the app's own. Returns its path.
#[tauri::command(async)]
pub fn save_backup_file(
    app: AppHandle,
    vault_id: &str,
    filename: &str,
    content: &str,
    folder: &str,
    prefix: &str,
    keep: usize,
) -> Result<String, String> {
    let dir = if folder.trim().is_empty() {
        let dir = own_folder(&app, vault_id)?;
        create_folder_at(Some(&dir))?;
        dir
    } else {
        chosen_folder(folder)?
    };
    // First: a backup never names a file that is not beside it.
    attachments::copy_beside(&attachments::files_of(&app, vault_id)?, &dir)?;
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
/// readable), in the app's folder and in the chosen one, except `keep_path`. A
/// chosen folder that is not there is an error: nobody knows what it holds.
/// The live backup has another name and is not touched.
#[tauri::command(async)]
pub fn vault_backups(
    app: AppHandle,
    vault_id: &str,
    folder: &str,
    prefix: &str,
    encrypted: bool,
    keep_path: &str,
    remove: bool,
) -> Result<Vec<String>, String> {
    let prefix = safe_filename(prefix, UNNAMED);
    let mut dirs = vec![own_folder(&app, vault_id)?];
    if !folder.trim().is_empty() && !dirs.contains(&user_path(folder)) {
        dirs.push(chosen_folder(folder)?);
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
    fn an_export_has_the_vault_then_its_attachments() {
        let dir = empty_folder("export");
        let attachment = dir.join("3f2a");
        fs::write(&attachment, [0, 159, 146, 150]).unwrap();
        let path = dir.join("v.twice");
        replace_file_with(&path, |file| write_vault_export(file, "vault text", &[attachment])).unwrap();
        let mut tar = tar::Archive::new(File::open(&path).unwrap());
        let found: Vec<(String, Vec<u8>)> = tar
            .entries()
            .unwrap()
            .map(|entry| {
                let mut entry = entry.unwrap();
                let mut content = Vec::new();
                io::Read::read_to_end(&mut entry, &mut content).unwrap();
                let name = String::from_utf8(entry.path_bytes().into_owned()).unwrap();
                (name, content)
            })
            .collect();
        assert_eq!(found[0], ("vault".into(), b"vault text".to_vec()));
        assert_eq!(found[1], ("twice-attachments/3f2a".into(), vec![0, 159, 146, 150]));
        assert_eq!(found.len(), 2);
    }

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
