//! The team dashboard, in a shared folder: one page for everyone, and a file of
//! data for each vault, which only that vault writes.

use std::collections::HashMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::files::{chosen_folder, replace_file, text, user_path};
use crate::{lock, log};

const PAGE_NAME: &str = "twice-dashboard.html";

/// The data of a vault, to be written.
struct Data {
    folder: String,
    filename: String,
    content: String,
}

#[derive(Default)]
pub struct DashboardState {
    /// Latest data not written yet, by vault; written on quit.
    pending: Mutex<HashMap<String, Data>>,
    /// Held during a write, so that quitting waits for it.
    writing: Mutex<()>,
}

/// `twice-dashboard-1a2b3c4d` and the extension, nothing else: the copies a sync
/// client makes after a conflict have a longer name.
fn is_own_name(name: &str, extension: &str) -> bool {
    name.strip_prefix("twice-dashboard-")
        .and_then(|rest| rest.strip_suffix(extension))
        .is_some_and(|id| id.len() == 8 && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')))
}

fn is_data_name(name: &str) -> bool {
    is_own_name(name, ".js")
}

fn write(data: &Data) -> Result<PathBuf, String> {
    if !is_data_name(&data.filename) {
        return Err("invalid dashboard file name".into());
    }
    let path = chosen_folder(&data.folder)?.join(&data.filename);
    replace_file(&path, data.content.as_bytes()).map_err(|e| format!("write dashboard: {e}"))?;
    Ok(path)
}

#[derive(Serialize)]
pub struct SharedFolder {
    /// Names of the data files, sorted.
    files: Vec<String>,
    /// The page as it is now; empty when there is none.
    page: String,
}

fn read_folder(folder: &str) -> Result<SharedFolder, String> {
    let dir = chosen_folder(folder)?;
    let failed = |e| format!("read dashboard folder: {e}");
    let mut files = Vec::new();
    for entry in fs::read_dir(&dir).map_err(failed)? {
        let name = entry.map_err(failed)?.file_name();
        files.extend(name.to_str().filter(|n| is_data_name(n)).map(String::from));
    }
    files.sort();
    let page = match fs::read(dir.join(PAGE_NAME)) {
        Ok(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
        Err(e) if e.kind() == ErrorKind::NotFound => String::new(),
        Err(e) => return Err(failed(e)),
    };
    Ok(SharedFolder { files, page })
}

fn write_page(folder: &str, content: &str) -> Result<(), String> {
    replace_file(&chosen_folder(folder)?.join(PAGE_NAME), content.as_bytes())
        .map_err(|e| format!("write dashboard page: {e}"))
}

/// Remove the data of a vault, or the page of its own it had up to version 4.5.
/// Gone is fine, but only if the folder is there: otherwise the drive may be
/// disconnected and the file still online.
fn remove(path: &Path) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !is_data_name(name) && !is_own_name(name, ".html") {
        return Err("not a dashboard file".into());
    }
    match fs::remove_file(path) {
        Err(e) if e.kind() == ErrorKind::NotFound => {
            if path.parent().is_some_and(Path::is_dir) {
                Ok(())
            } else {
                Err("folder not found".into())
            }
        }
        result => result.map_err(|e| format!("remove dashboard: {e}")),
    }
}

#[tauri::command]
pub fn queue_dashboard(
    app: AppHandle,
    vault_id: String,
    folder: String,
    filename: String,
    content: String,
) {
    let data = Data { folder, filename, content };
    lock(&app.state::<DashboardState>().pending).insert(vault_id, data);
}

#[tauri::command(async)]
pub fn read_dashboard_folder(folder: &str) -> Result<SharedFolder, String> {
    read_folder(folder)
}

#[tauri::command(async)]
pub fn write_dashboard_page(app: AppHandle, folder: &str, content: &str) -> Result<(), String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    write_page(folder, content)
}

/// Write the queued data, if any. Off the main thread: the folder can be slow.
#[tauri::command(async)]
pub fn write_dashboard(app: AppHandle, vault_id: String) -> Result<Option<String>, String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    let Some(data) = lock(&state.pending).remove(&vault_id) else {
        return Ok(None);
    };
    let result = write(&data);
    if result.is_err() {
        lock(&state.pending).entry(vault_id).or_insert(data);
    }
    result.map(|path| Some(text(&path)))
}

#[tauri::command(async)]
pub fn remove_dashboard(app: AppHandle, vault_id: &str, path: PathBuf) -> Result<(), String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    // Keep what is queued for another folder.
    lock(&state.pending)
        .retain(|id, data| id != vault_id || user_path(&data.folder).join(&data.filename) != path);
    remove(&path)
}

/// On quit: write the data still queued.
pub fn finish(app: &AppHandle) {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    for data in std::mem::take(&mut *lock(&state.pending)).into_values() {
        if let Err(e) = write(&data) {
            log::write(app, "ERROR", &format!("dashboard on quit: {e}"));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::{empty_folder, names};

    const MINE: &str = "twice-dashboard-1a2b3c4d.js";

    fn data(folder: &Path, filename: &str, content: &str) -> Data {
        Data { folder: text(folder), filename: filename.into(), content: content.into() }
    }

    #[test]
    fn data_is_replaced_and_removed() {
        let dir = empty_folder("dashboard");
        write(&data(&dir, MINE, "old")).unwrap();
        let path = write(&data(&dir, MINE, "new")).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        assert_eq!(names(&dir), [MINE]);
        remove(&path).unwrap();
        remove(&path).unwrap();
        assert!(names(&dir).is_empty());
    }

    #[test]
    fn only_exact_names_are_data() {
        assert!(is_data_name(MINE));
        for name in [
            "twice-dashboard.html",
            "twice-dashboard-1a2b3c4d.html",
            "twice-dashboard-1a2b3c4d-PC-ANNA.js",
            "twice-dashboard-1a2b3c4d (1).js",
            "twice-dashboard-1A2B3C4D.js",
            "twice-dashboard-1a2b3c4.js",
            "twice-dashboard-../../ab.js",
            "twice-dashboard-1a2b3c4d.js.tmp",
            "other.js",
        ] {
            assert!(!is_data_name(name), "{name}");
        }
    }

    #[test]
    fn folder_lists_the_data_and_the_page() {
        let dir = empty_folder("dashboard-list");
        let folder = text(&dir);
        assert!(read_folder(&folder).unwrap().page.is_empty());
        for name in ["twice-dashboard-ffffffff.js", MINE, "twice-dashboard-1a2b3c4d-PC.js", "notes.txt"] {
            fs::write(dir.join(name), "x").unwrap();
        }
        write_page(&folder, "page").unwrap();
        let found = read_folder(&folder).unwrap();
        assert_eq!(found.files, [MINE, "twice-dashboard-ffffffff.js"]);
        assert_eq!(found.page, "page");
    }

    #[test]
    fn never_touches_other_files_or_missing_folders() {
        let dir = empty_folder("dashboard-other");
        for name in ["report.html", PAGE_NAME, "twice-dashboard-1a2b3c4d-PC.js"] {
            let other = dir.join(name);
            fs::write(&other, "mine").unwrap();
            assert!(remove(&other).is_err(), "{name}");
            assert!(write(&data(&dir, name, "x")).is_err(), "{name}");
            assert_eq!(fs::read_to_string(&other).unwrap(), "mine");
        }
        // The page a vault had of its own, up to version 4.5.
        let old = dir.join("twice-dashboard-1a2b3c4d.html");
        fs::write(&old, "old").unwrap();
        remove(&old).unwrap();
        assert!(!old.exists());

        let gone = dir.join("not-connected");
        assert!(write(&data(&gone, MINE, "x")).is_err());
        assert!(write_page(&text(&gone), "x").is_err());
        assert!(read_folder(&text(&gone)).is_err());
        assert!(remove(&gone.join(MINE)).is_err());
        assert!(!gone.exists());
    }
}
