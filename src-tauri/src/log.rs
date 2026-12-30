//! `twice.log`, in the folder of the app.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::panic;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::AppHandle;

use crate::documents;
use crate::files::{app_data_dir, text};

const MAX_BYTES: usize = 2 * 1024 * 1024;

fn log_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("twice.log"))
}

/// Keep the newest half of a log that has grown too much.
fn trim_if_huge(path: &Path) {
    if !fs::metadata(path).is_ok_and(|meta| meta.len() > MAX_BYTES as u64) {
        return;
    }
    if let Ok(data) = fs::read(path) {
        let newest = &data[data.len().saturating_sub(MAX_BYTES / 2)..];
        let _ = fs::write(path, [b"--- twice.log truncated ---\n", newest].concat());
    }
}

/// Add one line. A log that cannot be written is never an error for the app.
pub fn write(app: &AppHandle, level: &str, message: &str) {
    let Ok(path) = log_path(app) else {
        return;
    };
    trim_if_huge(&path);
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "[unix:{seconds}] [{level}] {message}");
    }
}

/// Write the crashes of this side of the app in the log.
pub fn record_panics(app: AppHandle) {
    panic::set_hook(Box::new(move |info| {
        let place = info.location().map_or("unknown".into(), |l| l.to_string());
        let reason = info.payload_as_str().unwrap_or("no message");
        write(&app, "PANIC", &format!("PANIC at {place}: {reason}"));
        // The app stops here: they would stay, readable, until the next launch.
        documents::remove_opened(&app);
    }));
}

#[tauri::command]
pub fn get_log_path(app: AppHandle) -> Result<String, String> {
    Ok(text(&log_path(&app)?))
}

#[tauri::command]
pub fn append_log(app: AppHandle, level: &str, message: &str) {
    write(&app, level, message);
}
