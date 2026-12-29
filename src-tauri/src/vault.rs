//! The files of the vaults: one folder each, in `workspaces`.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::AppHandle;

use crate::files::{app_data_dir, replace_file, safe_id};
use crate::{documents, lock, log};

pub const VAULT_FILE: &str = "twice.sqlite.v5.b64";
pub const VAULTS_FOLDER: &str = "workspaces";
const DEFAULT_ID: &str = "default";

/// Held while a vault file is replaced or read for a copy: on Windows a file
/// that is being read may not be replaceable.
static FILE_IN_USE: Mutex<()> = Mutex::new(());

/// The name of a vault's folder.
pub fn folder_name(workspace_id: &str) -> String {
    safe_id(workspace_id, DEFAULT_ID)
}

fn vault_folder(app: &AppHandle, workspace_id: &str) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(VAULTS_FOLDER).join(folder_name(workspace_id)))
}

/// The file of older versions, when there was a single vault.
fn single_vault_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(VAULT_FILE))
}

/// `None` only when the file does not exist. A file that is there but cannot be
/// read (locked, damaged, empty) is an error: treating it as missing would start
/// a new vault and overwrite it.
fn read_file(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(data) if data.trim().is_empty() => Err("read vault: the file is empty".into()),
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("read vault: {e}")),
    }
}

/// A vault as it is on disk, for a copy of it.
pub fn read_for_copy(app: &AppHandle, workspace_id: &str) -> Result<String, String> {
    let _held = lock(&FILE_IN_USE);
    read_file(&vault_folder(app, workspace_id)?.join(VAULT_FILE))?
        .ok_or("the vault file does not exist".into())
}

#[tauri::command]
pub fn load_db_dump(app: AppHandle, workspace_id: &str) -> Result<Option<String>, String> {
    let data = read_file(&vault_folder(&app, workspace_id)?.join(VAULT_FILE))?;
    if data.is_none() && folder_name(workspace_id) == DEFAULT_ID {
        return read_file(&single_vault_file(&app)?);
    }
    Ok(data)
}

#[tauri::command]
pub fn save_db_dump(app: AppHandle, data: &str, workspace_id: &str) -> Result<(), String> {
    let _held = lock(&FILE_IN_USE);
    let dir = vault_folder(&app, workspace_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("create vault folder: {e}"))?;
    replace_file(&dir.join(VAULT_FILE), data.as_bytes()).map_err(|e| format!("write vault: {e}"))?;
    if folder_name(workspace_id) == DEFAULT_ID {
        // The vault is saved: this is tried again at the next save.
        if let Err(e) = remove_single_vault_file(&app) {
            log::write(&app, "WARN", &e);
        }
    }
    Ok(())
}

/// Once the default vault has its own file, the old one is a stale copy, maybe
/// readable.
fn remove_single_vault_file(app: &AppHandle) -> Result<(), String> {
    match fs::remove_file(single_vault_file(app)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(format!("remove old vault file: {e}")),
        _ => Ok(()),
    }
}

/// Delete a vault with its folder.
#[tauri::command]
pub fn delete_db_dump(app: AppHandle, workspace_id: &str) -> Result<(), String> {
    documents::remove_opened(&app);
    let dir = vault_folder(&app, workspace_id)?;
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("remove vault folder: {e}"))?;
    }
    if folder_name(workspace_id) == DEFAULT_ID {
        remove_single_vault_file(&app)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::empty_folder;

    fn vault_path(test: &str) -> PathBuf {
        empty_folder(test).join(VAULT_FILE)
    }

    #[test]
    fn missing_file_is_a_first_launch() {
        assert_eq!(read_file(&vault_path("missing")), Ok(None));
    }

    #[test]
    fn saved_file_reads_back() {
        let path = vault_path("saved");
        replace_file(&path, b"old").unwrap();
        replace_file(&path, b"new").unwrap();
        assert_eq!(read_file(&path), Ok(Some("new".into())));
    }

    #[test]
    fn empty_or_damaged_file_is_an_error() {
        let path = vault_path("damaged");
        for content in [&b""[..], b"\n", b"\xff\xfe"] {
            fs::write(&path, content).unwrap();
            assert!(read_file(&path).is_err());
        }
    }

    #[test]
    fn failed_write_is_an_error_and_keeps_the_old_file() {
        let path = vault_path("failed-write");
        replace_file(&path, b"good").unwrap();
        // A folder in place of the temporary file makes the write fail.
        fs::create_dir(path.with_extension("b64.tmp")).unwrap();
        assert!(replace_file(&path, b"next").is_err());
        assert_eq!(read_file(&path), Ok(Some("good".into())));
    }

    #[cfg(windows)]
    #[test]
    fn file_locked_by_another_program_is_an_error() {
        use std::os::windows::fs::OpenOptionsExt;
        let path = vault_path("locked");
        replace_file(&path, b"good").unwrap();
        let held = fs::OpenOptions::new().read(true).share_mode(0).open(&path).unwrap();
        assert!(read_file(&path).is_err());
        assert!(replace_file(&path, b"next").is_err());
        drop(held);
        assert_eq!(read_file(&path), Ok(Some("good".into())));
    }
}
