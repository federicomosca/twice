//! What opens outside the app: web addresses, folders, documents of a vault.

use std::ffi::OsStr;
use std::fs;
use std::path::Path;
use std::process::Command;

use base64::prelude::{Engine, BASE64_STANDARD};
use tauri::AppHandle;

use crate::files::{app_data_dir, safe_filename, safe_id, user_path};

const OPENED_FOLDER: &str = "opened-docs";

/// File types that Windows runs, or that can start a program, when opened.
const RUNNABLE_EXTENSIONS: &[&str] = &[
    "appinstaller", "application", "appref-ms", "appx", "appxbundle", "bat", "chm", "cmd", "com",
    "cpl", "diagcab", "exe", "gadget", "hta", "inf", "ins", "iso", "isp", "jar", "jnlp", "js",
    "jse", "library-ms", "lnk", "msc", "msi", "msix", "msixbundle", "msp", "mst", "pif", "ps1",
    "ps1xml", "ps2", "psc1", "psm1", "py", "pyc", "pyw", "pyz", "rdp", "reg", "scf", "scr", "sct",
    "search-ms", "settingcontent-ms", "shb", "shs", "theme", "themepack", "url", "vb", "vbe",
    "vbs", "vhd", "vhdx", "website", "ws", "wsc", "wsf", "wsh", "xbap", "xll",
];

fn is_runnable(filename: &str) -> bool {
    // Windows drops dots and spaces at the end of a name: “a.exe. ” is “a.exe”.
    filename
        .trim_end_matches(['.', ' '])
        .rsplit_once('.')
        .is_some_and(|(_, ext)| RUNNABLE_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
}

fn is_web_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("http://") || lower.starts_with("https://")
}

/// Open a web address or a file with the program the system uses for it.
/// Windows is asked directly: a command prompt would read `&` as a second command.
#[cfg(windows)]
fn open_with_system(target: &OsStr) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null;

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: isize,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show: i32,
        ) -> isize;
    }
    const SW_SHOWNORMAL: i32 = 1;

    let wide: Vec<u16> = target.encode_wide().chain([0]).collect();
    // SAFETY: `wide` ends with a zero and outlives the call; the rest is optional.
    let code = unsafe { ShellExecuteW(0, null(), wide.as_ptr(), null(), null(), SW_SHOWNORMAL) };
    // Values up to 32 are error codes.
    if code > 32 {
        Ok(())
    } else {
        Err(format!("Windows could not open it (code {code})"))
    }
}

#[cfg(not(windows))]
fn open_with_system(target: &OsStr) -> Result<(), String> {
    let opener = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    Command::new(opener)
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("{opener}: {e}"))
}

/// Open a folder, or the folder of a file with the file selected.
#[cfg(windows)]
fn reveal(path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    let select = if path.is_dir() { "" } else { "/select," };
    // As one raw argument: Explorer does not find a path with spaces otherwise.
    Command::new("explorer")
        .raw_arg(format!("{select}\"{}\"", path.display()))
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("explorer: {e}"))
}

#[cfg(not(windows))]
fn reveal(path: &Path) -> Result<(), String> {
    let folder = if path.is_dir() { Some(path) } else { path.parent() };
    open_with_system(folder.ok_or("no parent folder")?.as_os_str())
}

/// Show a file in its folder, or the nearest folder that still exists.
#[tauri::command]
pub fn reveal_path(path: &str) -> Result<(), String> {
    let path = user_path(path);
    let existing = path.ancestors().find(|p| p.is_absolute() && p.exists());
    reveal(existing.ok_or_else(|| format!("path not found: {}", path.display()))?)
}

/// Open a web address in the user's browser.
#[tauri::command]
pub fn open_url(url: &str) -> Result<(), String> {
    if !is_web_url(url) {
        return Err("only http(s) URLs are allowed".into());
    }
    open_with_system(OsStr::new(url))
}

/// Write a document of the vault in the app's folder and open it with its
/// program. A file that would run is shown in its folder instead: returns
/// whether it was opened.
#[tauri::command]
pub fn open_vault_document(
    app: AppHandle,
    filename: &str,
    content_b64: &str,
    doc_id: &str,
) -> Result<bool, String> {
    let bytes = BASE64_STANDARD
        .decode(content_b64)
        .map_err(|e| format!("damaged document: {e}"))?;
    let dir = app_data_dir(&app)?.join(OPENED_FOLDER).join(safe_id(doc_id, "doc"));
    fs::create_dir_all(&dir).map_err(|e| format!("create documents folder: {e}"))?;
    let name = safe_filename(filename, "document");
    let path = dir.join(&name);
    fs::write(&path, bytes).map_err(|e| format!("write document: {e}"))?;
    if is_runnable(&name) {
        reveal(&path)?;
        return Ok(false);
    }
    open_with_system(path.as_os_str())?;
    Ok(true)
}

/// Remove the opened documents, which are readable. One still open in another
/// program stays until the next launch or quit.
pub fn remove_opened(app: &AppHandle) {
    if let Ok(dir) = app_data_dir(app) {
        let _ = fs::remove_dir_all(dir.join(OPENED_FOLDER));
    }
}

#[tauri::command]
pub fn clear_opened_documents(app: AppHandle) {
    remove_opened(&app);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_addresses_are_opened() {
        assert!(is_web_url("https://example.com/?a=1&b=2"));
        assert!(is_web_url("HTTP://example.com"));
        assert!(!is_web_url("file:///C:/Windows"));
        assert!(!is_web_url("example.com"));
    }

    #[test]
    fn files_that_run_are_recognised() {
        for name in ["a.exe", "report.pdf.BAT", "a.exe. ", "link.lnk"] {
            assert!(is_runnable(name), "{name}");
        }
        for name in ["report.pdf", "R&D plan.docx", "exe", "notes.txt", "page.html"] {
            assert!(!is_runnable(name), "{name}");
        }
    }
}
