//! The files of the documents: one each, in a folder beside the vault. The page
//! encrypts them. They are written once and never change, so the backups have
//! theirs in a folder beside them, and only the new ones are copied.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::AppHandle;

use crate::files::{create_folder_at, replace_file, safe_id, user_path};
use crate::{backups, lock, vault};

pub const FOLDER: &str = "twice-attachments";

fn folder(app: &AppHandle, vault_id: &str) -> Result<PathBuf, String> {
    Ok(vault::vault_folder(app, vault_id)?.join(FOLDER))
}

/// The files of a vault, complete: not the ones being written.
pub fn files_of(app: &AppHandle, vault_id: &str) -> Result<Vec<PathBuf>, String> {
    files_in(&folder(app, vault_id)?)
}

fn files_in(dir: &Path) -> Result<Vec<PathBuf>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(dir).map_err(|e| format!("read attachments: {e}"))?;
    let paths = entries.flatten().map(|entry| entry.path());
    Ok(paths.filter(|path| path.is_file() && path.extension().is_none()).collect())
}

/// The folders beside the backups: those of the app and those the user chose.
fn beside_backups(app: &AppHandle, vault_id: &str, chosen: &str) -> Result<Vec<PathBuf>, String> {
    let mut dirs = vec![backups::own_folder(app, vault_id)?.join(FOLDER)];
    if !chosen.trim().is_empty() {
        dirs.push(user_path(chosen).join(FOLDER));
    }
    Ok(dirs)
}

/// Copy to `dir` the files that are not there yet.
pub fn copy_beside(files: &[PathBuf], dir: &Path) -> Result<(), String> {
    let dir = dir.join(FOLDER);
    for file in files {
        let copy = dir.join(file.file_name().unwrap_or_default());
        if !copy.exists() {
            copy_file(file, &copy)?;
        }
    }
    Ok(())
}

fn copy_file(from: &Path, to: &Path) -> Result<(), String> {
    fs::read(from).map_err(|e| format!("read attachment: {e}")).and_then(|data| write_file(to, &data))
}

fn write_file(to: &Path, data: &[u8]) -> Result<(), String> {
    // One at a time: two copies of a file would share the name it has while it is
    // written. The live backup and a dated one can start together.
    static WRITING: Mutex<()> = Mutex::new(());
    let _writing = lock(&WRITING);
    create_folder_at(to.parent())?;
    replace_file(to, data).map_err(|e| format!("write attachment: {e}"))
}

/// Put `file` back from the first of `dirs` that has it. Returns whether one did.
fn bring_back(file: &Path, dirs: &[PathBuf]) -> Result<bool, String> {
    let name = file.file_name().unwrap_or_default();
    match dirs.iter().map(|dir| dir.join(name)).find(|copy| copy.is_file()) {
        Some(copy) => copy_file(&copy, file).map(|()| true),
        None => Ok(false),
    }
}

/// The name of a file: an id has no dot, unlike a file being written.
fn file_name(id: &str) -> String {
    safe_id(id, "file").replace('.', "_")
}

/// What comes as bytes, with the rest in the headers.
pub fn bytes_and_header<'a>(
    request: &'a Request<'_>,
    header: &str,
) -> Result<(&'a [u8], String), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("bytes expected".into());
    };
    Ok((bytes, text_header(request, header)?))
}

/// The page writes the headers as in an address: they have only plain letters.
pub fn text_header(request: &Request<'_>, name: &str) -> Result<String, String> {
    let value = request.headers().get(name).and_then(|value| value.to_str().ok());
    let value = value.ok_or_else(|| format!("{name} is missing"))?;
    Ok(percent_encoding::percent_decode_str(value).decode_utf8_lossy().into_owned())
}

#[tauri::command(async)]
pub fn save_attachment(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let (bytes, id) = bytes_and_header(&request, "file-id")?;
    let dir = folder(&app, &text_header(&request, "vault-id")?)?;
    write_file(&dir.join(file_name(&id)), bytes)
}

/// A file that is missing, or `damaged`, is first put back from a backup.
#[tauri::command(async)]
pub fn load_attachment(
    app: AppHandle,
    vault_id: &str,
    file_id: &str,
    chosen: &str,
    damaged: bool,
) -> Result<Response, String> {
    let file = folder(&app, vault_id)?.join(file_name(file_id));
    if (damaged || !file.is_file())
        && !bring_back(&file, &beside_backups(&app, vault_id, chosen)?)?
    {
        return Err("attachment not found".into());
    }
    fs::read(&file).map(Response::new).map_err(|e| format!("read attachment: {e}"))
}

/// Put back from the backups the files that are missing; the ids of those that
/// are nowhere.
#[tauri::command(async)]
pub fn missing_attachments(
    app: AppHandle,
    vault_id: &str,
    chosen: &str,
    ids: Vec<String>,
) -> Result<Vec<String>, String> {
    let dir = folder(&app, vault_id)?;
    let copies = beside_backups(&app, vault_id, chosen)?;
    let mut missing = Vec::new();
    for id in ids {
        let file = dir.join(file_name(&id));
        if !file.is_file() && !bring_back(&file, &copies)? {
            missing.push(id);
        }
    }
    Ok(missing)
}

/// Delete files that nothing uses any more, also beside the backups.
#[tauri::command(async)]
pub fn remove_attachments(
    app: AppHandle,
    vault_id: &str,
    chosen: &str,
    ids: Vec<String>,
) -> Result<(), String> {
    let mut dirs = beside_backups(&app, vault_id, chosen)?;
    dirs.push(folder(&app, vault_id)?);
    for file in dirs.iter().flat_map(|dir| ids.iter().map(|id| dir.join(file_name(id)))) {
        if file.exists() {
            fs::remove_file(&file).map_err(|e| format!("delete attachment: {e}"))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::{empty_folder, names};

    #[test]
    fn only_new_files_are_copied_beside_a_backup() {
        let vault = empty_folder("attachments-vault");
        let backup = empty_folder("attachments-backup");
        for (name, content) in [("a", "one"), ("b", "two"), ("c.tmp", "half")] {
            fs::write(vault.join(name), content).unwrap();
        }
        fs::create_dir(backup.join(FOLDER)).unwrap();
        // Already there: it is not written again.
        fs::write(backup.join(FOLDER).join("a"), "copied before").unwrap();
        copy_beside(&files_in(&vault).unwrap(), &backup).unwrap();
        assert_eq!(names(&backup.join(FOLDER)), ["a", "b"]);
        assert_eq!(fs::read_to_string(backup.join(FOLDER).join("a")).unwrap(), "copied before");
        assert_eq!(fs::read_to_string(backup.join(FOLDER).join("b")).unwrap(), "two");
    }

    #[test]
    fn copies_of_the_same_files_can_run_together() {
        let vault = empty_folder("attachments-together");
        let backup = empty_folder("attachments-together-backup");
        let ids: Vec<String> = (0..40).map(|n| n.to_string()).collect();
        for id in &ids {
            fs::write(vault.join(id), vec![7; 20_000]).unwrap();
        }
        let files = files_in(&vault).unwrap();
        std::thread::scope(|scope| {
            let copies: Vec<_> =
                (0..4).map(|_| scope.spawn(|| copy_beside(&files, &backup))).collect();
            for copy in copies {
                assert_eq!(copy.join().unwrap(), Ok(()));
            }
        });
        assert_eq!(names(&backup.join(FOLDER)).len(), ids.len());
    }

    #[test]
    fn a_vault_without_files_makes_no_folder() {
        let dir = empty_folder("attachments-none");
        assert!(files_in(&dir.join(FOLDER)).unwrap().is_empty());
        copy_beside(&[], &dir).unwrap();
        assert!(names(&dir).is_empty());
    }

    #[test]
    fn a_missing_file_comes_back_from_the_first_backup_that_has_it() {
        let dir = empty_folder("attachments-back");
        let (first, second) = (dir.join("first"), dir.join("second"));
        fs::create_dir(&second).unwrap();
        fs::write(second.join("a"), "content").unwrap();
        let file = dir.join("vault").join("a");
        assert!(bring_back(&file, &[first.clone(), second]).unwrap());
        assert_eq!(fs::read_to_string(&file).unwrap(), "content");
        assert!(!bring_back(&dir.join("b"), &[first]).unwrap());
    }

    #[test]
    fn an_id_never_leads_to_another_folder_nor_to_a_file_being_written() {
        assert_eq!(file_name("../../secret"), "______secret");
        assert_eq!(file_name("a.tmp"), "a_tmp");
        assert_eq!(file_name("3f2a-77"), "3f2a-77");
    }
}
