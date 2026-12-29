//! The live backup: one file in a chosen folder, that follows the vault. The
//! attachments are in a folder beside it.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager};

use crate::files::{chosen_folder, replace_file, safe_filename, text};
use crate::{attachments, lock, log, vault};

/// Where the live backup of a vault goes.
#[derive(Clone)]
struct Target {
    folder: String,
    /// File name without extension.
    stem: String,
}

#[derive(Default)]
pub struct LiveCopyState {
    /// Saved changes not copied yet, by vault; written on quit.
    pending: Mutex<HashMap<String, Target>>,
    /// Held during a copy, so that quitting waits for it.
    copying: Mutex<()>,
}

/// Write `data` as the live backup in `target`, replacing the previous one.
fn write(data: &str, target: &Target) -> Result<PathBuf, String> {
    const PLAIN: &str = "b64";
    const ENCRYPTED: &str = "twiceenc.json";
    let dir = chosen_folder(&target.folder)?;
    // Base64 of the SQLite header, or the JSON of an encrypted vault.
    let (extension, other) = if data.starts_with("U1FMaXRl") {
        (PLAIN, ENCRYPTED)
    } else if data.starts_with('{') {
        (ENCRYPTED, PLAIN)
    } else {
        return Err("the vault file is damaged: the previous copy was kept".into());
    };
    let stem = safe_filename(&target.stem, "twice-live-copy");
    let path = dir.join(format!("{stem}.{extension}"));
    // An unchanged file is not written again: the drive would upload it.
    let unchanged = fs::metadata(&path).is_ok_and(|m| m.len() == data.len() as u64)
        && fs::read(&path).is_ok_and(|old| old == data.as_bytes());
    if !unchanged {
        replace_file(&path, data.as_bytes()).map_err(|e| format!("write live backup: {e}"))?;
    }
    // Encryption was turned on or off: do not leave the old form behind.
    let other = dir.join(format!("{stem}.{other}"));
    if other.exists() {
        fs::remove_file(&other)
            .map_err(|e| format!("remove old live backup {}: {e}", other.display()))?;
    }
    Ok(path)
}

/// Copy the vault file as it is on disk, so an encrypted vault stays encrypted.
/// The caller holds `copying`. Returns the path of the copy.
fn copy_vault(app: &AppHandle, vault_id: &str, target: &Target) -> Result<String, String> {
    let data = vault::read_for_copy(app, vault_id)?;
    // First: the copy never names a file that is not beside it.
    let files = attachments::files_of(app, vault_id)?;
    attachments::copy_beside(&files, &chosen_folder(&target.folder)?)?;
    write(&data, target).map(|path| text(&path))
}

/// Refresh the live backup now. Off the main thread: the folder can be slow.
#[tauri::command(async)]
pub fn save_live_copy(
    app: AppHandle,
    vault_id: String,
    folder: String,
    stem: String,
) -> Result<String, String> {
    let live = app.state::<LiveCopyState>();
    let _copying = lock(&live.copying);
    // Taken before reading: a change saved from now on queues a new copy.
    lock(&live.pending).remove(&vault_id);
    let target = Target { folder, stem };
    let result = copy_vault(&app, &vault_id, &target);
    if result.is_err() {
        lock(&live.pending).entry(vault_id).or_insert(target);
    }
    result
}

/// Remember that a vault has changes to copy, in case the app quits first.
#[tauri::command]
pub fn queue_live_copy(app: AppHandle, vault_id: String, folder: String, stem: String) {
    lock(&app.state::<LiveCopyState>().pending).insert(vault_id, Target { folder, stem });
}

#[tauri::command]
pub fn cancel_live_copy(app: AppHandle, vault_id: &str) {
    lock(&app.state::<LiveCopyState>().pending).remove(vault_id);
}

/// On quit: wait for a running copy, then write the ones still queued.
pub fn finish(app: &AppHandle) {
    let live = app.state::<LiveCopyState>();
    let _copying = lock(&live.copying);
    let pending = std::mem::take(&mut *lock(&live.pending));
    for (vault_id, target) in pending {
        if let Err(e) = copy_vault(app, &vault_id, &target) {
            log::write(app, "ERROR", &format!("live backup on quit: {e}"));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::{empty_folder, names};

    const PLAIN_DATA: &str = "U1FMaXRlIGZvcm1hdCAz";
    const ENCRYPTED_DATA: &str = r#"{"magic":"x"}"#;

    /// Empty folder with a live backup target in it.
    fn live_target(test: &str) -> (PathBuf, Target) {
        let dir = empty_folder(test);
        let target = Target { folder: text(&dir), stem: "twice-live-copy-vault-1a2b3c4d".into() };
        (dir, target)
    }

    #[test]
    fn live_copy_replaces_only_itself() {
        let (dir, target) = live_target("live-replace");
        let dated = "twice.vault.default.sqlite.v5-2026-12-21-1432.b64";
        fs::write(dir.join(dated), "backup").unwrap();
        write(PLAIN_DATA, &target).unwrap();
        let newer = format!("{PLAIN_DATA}AAAA");
        let path = write(&newer, &target).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), newer);
        assert_eq!(names(&dir), ["twice-live-copy-vault-1a2b3c4d.b64", dated]);
    }

    #[test]
    fn encrypting_the_vault_removes_the_readable_live_copy() {
        let (dir, target) = live_target("live-encrypted");
        write(PLAIN_DATA, &target).unwrap();
        let path = write(ENCRYPTED_DATA, &target).unwrap();
        assert_eq!(fs::read_to_string(path).unwrap(), ENCRYPTED_DATA);
        assert_eq!(names(&dir), ["twice-live-copy-vault-1a2b3c4d.twiceenc.json"]);
    }

    #[test]
    fn failed_live_copy_is_an_error_and_keeps_the_old_one() {
        let (dir, target) = live_target("live-failed");
        let path = write(PLAIN_DATA, &target).unwrap();
        assert!(write("damaged", &target).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), PLAIN_DATA);

        // Missing folder: reported, not created.
        let gone = dir.join("not-connected");
        let folder = text(&gone);
        let missing = Target { folder, ..target.clone() };
        assert!(write(PLAIN_DATA, &missing).is_err());
        assert!(!gone.exists());

        let unset = Target { folder: " ".into(), ..target };
        assert!(write(PLAIN_DATA, &unset).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn live_copy_waits_for_a_file_held_briefly() {
        use std::os::windows::fs::OpenOptionsExt;
        let (_dir, target) = live_target("live-held");
        let path = write(PLAIN_DATA, &target).unwrap();
        let held = fs::OpenOptions::new().read(true).share_mode(1).open(&path).unwrap();
        let release = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(400));
            drop(held);
        });
        let newer = format!("{PLAIN_DATA}AAAA");
        write(&newer, &target).unwrap();
        release.join().unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), newer);
    }
}
