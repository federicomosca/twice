//! The team dashboard: a page written in a shared folder.

use std::collections::HashMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Manager};

use crate::files::{chosen_folder, replace_file, text, user_path};
use crate::{lock, log};

struct Page {
    folder: String,
    filename: String,
    content: String,
}

#[derive(Default)]
pub struct DashboardState {
    /// Latest page not written yet, by vault; written on quit.
    pending: Mutex<HashMap<String, Page>>,
    /// Held during a write, so that quitting waits for it.
    writing: Mutex<()>,
}

/// Only files named like this are ever written or removed.
fn is_dashboard_name(name: &str) -> bool {
    name.starts_with("twice-dashboard-")
        && name.ends_with(".html")
        && !name.contains(['/', '\\', ':'])
}

fn write(page: &Page) -> Result<PathBuf, String> {
    if !is_dashboard_name(&page.filename) {
        return Err("invalid dashboard file name".into());
    }
    let path = chosen_folder(&page.folder)?.join(&page.filename);
    replace_file(&path, page.content.as_bytes()).map_err(|e| format!("write dashboard: {e}"))?;
    Ok(path)
}

/// Gone is fine, but only if the folder is there: otherwise the drive may be
/// disconnected and the page still online.
fn remove(path: &Path) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !is_dashboard_name(name) {
        return Err("not a dashboard page".into());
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
    workspace_id: String,
    folder: String,
    filename: String,
    content: String,
) {
    let page = Page { folder, filename, content };
    lock(&app.state::<DashboardState>().pending).insert(workspace_id, page);
}

/// Write the queued page, if any. Off the main thread: the folder can be slow.
#[tauri::command(async)]
pub fn write_dashboard(app: AppHandle, workspace_id: String) -> Result<Option<String>, String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    let Some(page) = lock(&state.pending).remove(&workspace_id) else {
        return Ok(None);
    };
    let result = write(&page);
    if result.is_err() {
        lock(&state.pending).entry(workspace_id).or_insert(page);
    }
    result.map(|path| Some(text(&path)))
}

#[tauri::command(async)]
pub fn remove_dashboard(app: AppHandle, workspace_id: &str, path: PathBuf) -> Result<(), String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    // Keep a page queued for another folder.
    lock(&state.pending)
        .retain(|id, page| id != workspace_id || user_path(&page.folder).join(&page.filename) != path);
    remove(&path)
}

/// On quit: write the pages still queued.
pub fn finish(app: &AppHandle) {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    for page in std::mem::take(&mut *lock(&state.pending)).into_values() {
        if let Err(e) = write(&page) {
            log::write(app, "ERROR", &format!("dashboard on quit: {e}"));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::testing::{empty_folder, names};

    #[test]
    fn dashboard_is_replaced_and_removed() {
        let dir = empty_folder("dashboard");
        let mut page = Page {
            folder: text(&dir),
            filename: "twice-dashboard-1a2b3c4d.html".into(),
            content: "old".into(),
        };
        write(&page).unwrap();
        page.content = "new".into();
        let path = write(&page).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        assert_eq!(names(&dir), ["twice-dashboard-1a2b3c4d.html"]);
        remove(&path).unwrap();
        remove(&path).unwrap();
        assert!(names(&dir).is_empty());
    }

    #[test]
    fn dashboard_never_touches_other_files_or_missing_folders() {
        let dir = empty_folder("dashboard-other");
        let other = dir.join("report.html");
        fs::write(&other, "mine").unwrap();
        assert!(remove(&other).is_err());
        let mut page = Page {
            folder: text(&dir),
            filename: "report.html".into(),
            content: "x".into(),
        };
        assert!(write(&page).is_err());
        assert_eq!(fs::read_to_string(&other).unwrap(), "mine");

        let gone = dir.join("not-connected");
        page.folder = text(&gone);
        page.filename = "twice-dashboard-1.html".into();
        assert!(write(&page).is_err());
        assert!(remove(&gone.join(&page.filename)).is_err());
        assert!(!gone.exists());
    }
}
