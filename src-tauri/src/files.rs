//! Names and paths of files, and the one way to write them.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use percent_encoding::percent_decode_str;
use tauri::{AppHandle, Manager};

/// The folder of the app (`%APPDATA%\it.dogs.twice`), which survives updates.
pub fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("create app data dir: {e}"))?;
    Ok(dir)
}

#[tauri::command]
pub fn get_data_dir(app: AppHandle) -> Result<String, String> {
    Ok(text(&app_data_dir(&app)?))
}

/// A path as the page receives it.
pub fn text(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

/// `path` with something added at the end of its name.
fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(suffix);
    name.into()
}

pub fn replace_file(path: &Path, data: &[u8]) -> io::Result<()> {
    replace_file_with(path, |file| file.write_all(data))
}

/// Write next to the target and rename, so a failed write keeps the old file.
pub fn replace_file_with(
    path: &Path,
    write: impl FnOnce(&mut File) -> io::Result<()>,
) -> io::Result<()> {
    let tmp = with_suffix(path, ".tmp");
    let result = File::create(&tmp)
        .and_then(|mut file| {
            write(&mut file)?;
            // On disk before it replaces the old one, or a power cut loses both.
            file.sync_all()
        })
        .and_then(|()| rename_with_retry(&tmp, path));
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

/// A sync client can hold the file for a moment while it uploads it.
fn rename_with_retry(from: &Path, to: &Path) -> io::Result<()> {
    for _ in 0..3 {
        if fs::rename(from, to).is_ok() {
            return Ok(());
        }
        thread::sleep(Duration::from_millis(300));
    }
    fs::rename(from, to)
}

/// An id as the name of a folder: it can never lead to another folder.
pub fn safe_id(id: &str, fallback: &str) -> String {
    let safe: String = id
        .trim()
        .chars()
        .map(|c| match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' | '.' | '_' | '-' => c,
            _ => '_',
        })
        .take(80)
        .collect();
    if safe.is_empty() {
        fallback.to_string()
    } else if safe.chars().all(|c| c == '.') {
        // “.” and “..” would be the folder of every vault, or the one above it.
        safe.replace('.', "_")
    } else {
        safe
    }
}

/// A file name without its folders and the characters Windows refuses.
pub fn safe_filename(filename: &str, fallback: &str) -> String {
    // Not with `Path`, which on Windows reads “a:b” as a file on drive A.
    let name = filename.rsplit(['/', '\\']).next().unwrap_or("");
    let safe: String = name
        .trim()
        .chars()
        .map(|c| match c {
            ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0' => '_',
            _ => c,
        })
        .take(180)
        .collect();
    match safe.as_str() {
        "" | "." | ".." => fallback.to_string(),
        _ => safe,
    }
}

/// A path typed or pasted by the user: without quotes, and from a `file://`
/// address too.
pub fn user_path(raw: &str) -> PathBuf {
    let mut path = raw.trim();
    for quote in ['"', '\''] {
        if let Some(inner) = path.strip_prefix(quote).and_then(|p| p.strip_suffix(quote)) {
            path = inner.trim();
        }
    }
    let is_address = path.get(..7).is_some_and(|start| start.eq_ignore_ascii_case("file://"));
    let path = if is_address {
        // file:///C:/Users/... or file://server/share
        let rest = percent_decode_str(path[7..].trim_start_matches('/')).decode_utf8_lossy();
        if !cfg!(windows) {
            format!("/{rest}")
        } else if rest.as_bytes().get(1) == Some(&b':') {
            rest.into_owned()
        } else {
            format!(r"\\{rest}")
        }
    } else {
        path.to_string()
    };
    if cfg!(windows) {
        path.replace('/', "\\").into()
    } else {
        path.into()
    }
}

/// A folder chosen by the user. It is never created here: a missing one usually
/// means a drive that is not connected, and a new one would not be synced.
pub fn chosen_folder(raw: &str) -> Result<PathBuf, String> {
    if raw.trim().is_empty() {
        return Err("choose a folder first".into());
    }
    let dir = user_path(raw);
    if dir.is_dir() {
        Ok(dir)
    } else {
        Err(format!("folder not found: {}", dir.display()))
    }
}

/// "ok", "missing", "file" or "relative", for a folder typed in Settings.
#[tauri::command(async)]
pub fn folder_state(path: &str) -> &'static str {
    let dir = user_path(path);
    if !dir.is_absolute() {
        "relative"
    } else if dir.is_dir() {
        "ok"
    } else if dir.exists() {
        "file"
    } else {
        "missing"
    }
}

/// The folder a file goes in.
pub fn create_folder_at(dir: Option<&Path>) -> Result<(), String> {
    dir.map_or(Ok(()), fs::create_dir_all).map_err(|e| format!("create folder: {e}"))
}

#[tauri::command(async)]
pub fn create_folder(path: &str) -> Result<(), String> {
    let dir = user_path(path);
    if !dir.is_absolute() {
        return Err("enter the full path of the folder".into());
    }
    fs::create_dir_all(dir).map_err(|e| format!("create folder: {e}"))
}

/// Shared by the tests of the other modules.
#[cfg(test)]
pub mod testing {
    use super::*;

    /// New empty folder for one test.
    pub fn empty_folder(test: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("twice-{test}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// Names of the files in a folder, sorted.
    pub fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }
}

#[cfg(test)]
mod tests {
    use super::testing::empty_folder;
    use super::*;

    #[test]
    fn id_never_leaves_its_folder() {
        assert_eq!(safe_id("", "default"), "default");
        assert_eq!(safe_id(".", "default"), "_");
        assert_eq!(safe_id(" .. ", "default"), "__");
        assert_eq!(safe_id("../a", "default"), ".._a");
        assert_eq!(safe_id("3f2a-9c.1", "default"), "3f2a-9c.1");
    }

    #[test]
    fn filename_never_leaves_its_folder() {
        assert_eq!(safe_filename("../../a.b64", "x"), "a.b64");
        assert_eq!(safe_filename(r"C:\Users\a.b64", "x"), "a.b64");
        assert_eq!(safe_filename("a:b?.txt", "x"), "a_b_.txt");
        assert_eq!(safe_filename("..", "x"), "x");
        assert_eq!(safe_filename(" ", "x"), "x");
    }

    #[test]
    fn pasted_paths_are_cleaned() {
        let (plain, address) = if cfg!(windows) {
            (r"C:\My docs", "file:///C:/My%20docs")
        } else {
            ("/My docs", "FILE:///My%20docs")
        };
        for raw in [plain.to_string(), format!(" \"{plain}\" "), format!("'{plain}'"), address.to_string()] {
            assert_eq!(user_path(&raw), PathBuf::from(plain), "{raw}");
        }
        assert_eq!(user_path("\""), PathBuf::from("\""));
    }

    #[test]
    fn folder_state_tells_missing_from_wrong() {
        let dir = empty_folder("folder-state");
        let file = dir.join("file");
        fs::write(&file, "x").unwrap();
        assert_eq!(folder_state(&text(&dir)), "ok");
        assert_eq!(folder_state(&text(&dir.join("nope"))), "missing");
        assert_eq!(folder_state(&text(&file)), "file");
        assert_eq!(folder_state("backups"), "relative");
    }
}
