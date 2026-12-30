//! What opens outside the app: web addresses, folders, documents of a vault.

use std::ffi::OsStr;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::ipc::Request;
use tauri::AppHandle;

use crate::attachments::{bytes_and_header, text_header};
use crate::files::{app_data_dir, safe_filename, safe_id, user_path};
use crate::lock;

const OPENED_FOLDER: &str = "opened-docs";

/// How long an opened document stays after it was last written.
const OPENED_FOR: Duration = Duration::from_secs(30 * 60);

/// Held while a document is written, so that its folder is not removed meanwhile.
static OPENED: Mutex<()> = Mutex::new(());

/// File types that can start a program or a script when opened: what Windows runs,
/// Office files with macros or links to data, web pages and drawings with scripts.
const RUNNABLE_EXTENSIONS: &[&str] = &[
    "accda", "accdb", "accde", "accdr", "ade", "adp", "appinstaller", "application", "appref-ms",
    "appx", "appxbundle", "bat", "chm", "cmd", "com", "cpl", "diagcab", "docm", "dotm", "dqy",
    "exe", "gadget", "hta", "htm", "html", "inf", "ins", "iqy", "iso", "isp", "jar", "jnlp", "js",
    "jse", "library-ms", "lnk", "mam", "mda", "mdb", "mde", "mht", "mhtml", "msc", "msi", "msix",
    "msixbundle", "msp", "mst", "odc", "one", "onepkg", "onetoc2", "oqy", "pif", "potm", "ppa",
    "ppam", "ppsm", "pptm", "ps1", "ps1xml", "ps2", "psc1", "psm1", "py", "pyc", "pyw", "pyz",
    "rdp", "reg", "rqy", "scf", "scr", "sct", "search-ms", "settingcontent-ms", "shb", "shs",
    "shtml", "sldm", "slk", "svg", "svgz", "theme", "themepack", "url", "vb", "vbe", "vbs", "vhd",
    "vhdx", "vsdm", "vssm", "vstm", "vsto", "wbk", "website", "wll", "ws", "wsc", "wsf", "wsh",
    "xbap", "xht", "xhtml", "xla", "xlam", "xll", "xlm", "xlsb", "xlsm", "xltm", "xml", "xsl",
    "xslt",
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
pub fn open_vault_document(app: AppHandle, request: Request<'_>) -> Result<bool, String> {
    let (bytes, filename) = bytes_and_header(&request, "filename")?;
    let doc_id = text_header(&request, "doc-id")?;
    let dir = app_data_dir(&app)?.join(OPENED_FOLDER).join(safe_id(&doc_id, "doc"));
    let name = safe_filename(&filename, "document");
    let path = dir.join(&name);
    {
        let _held = lock(&OPENED);
        fs::create_dir_all(&dir).map_err(|e| format!("create documents folder: {e}"))?;
        fs::write(&path, bytes).map_err(|e| format!("write document: {e}"))?;
    }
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

/// Now and then, remove the opened documents that are no longer needed.
pub fn watch_opened(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(5 * 60));
        if let Ok(dir) = app_data_dir(&app) {
            remove_older(&dir.join(OPENED_FOLDER), OPENED_FOR);
        }
    });
}

/// Remove the documents in `opened`, one folder each, not written for `age`. One
/// that another program holds stays until the next time.
fn remove_older(opened: &Path, age: Duration) {
    let _held = lock(&OPENED);
    for folder in fs::read_dir(opened).into_iter().flatten().flatten() {
        for file in fs::read_dir(folder.path()).into_iter().flatten().flatten() {
            let written = file.metadata().and_then(|meta| meta.modified()).ok();
            if written.and_then(|time| time.elapsed().ok()).is_some_and(|old| old >= age) {
                let _ = fs::remove_file(file.path());
            }
        }
        // Only when it is empty.
        let _ = fs::remove_dir(folder.path());
    }
}

#[tauri::command]
pub fn clear_opened_documents(app: AppHandle) {
    remove_opened(&app);
}

#[cfg(test)]
mod tests {
    use std::time::SystemTime;

    use super::*;
    use crate::files::testing::empty_folder;

    #[test]
    fn only_web_addresses_are_opened() {
        assert!(is_web_url("https://example.com/?a=1&b=2"));
        assert!(is_web_url("HTTP://example.com"));
        assert!(!is_web_url("file:///C:/Windows"));
        assert!(!is_web_url("example.com"));
    }

    #[test]
    fn files_that_run_are_recognised() {
        for name in ["a.exe", "report.pdf.BAT", "a.exe. ", "link.lnk", "budget.XLSM", "logo.svg", "page.html"] {
            assert!(is_runnable(name), "{name}");
        }
        for name in ["report.pdf", "R&D plan.docx", "exe", "notes.txt", "budget.xlsx", "photo.png"] {
            assert!(!is_runnable(name), "{name}");
        }
    }
    #[test]
    fn only_the_documents_opened_long_ago_are_removed() {
        let opened = empty_folder("opened-docs");
        for (doc, minutes) in [("old", 40), ("new", 1)] {
            fs::create_dir(opened.join(doc)).unwrap();
            let file = fs::File::create(opened.join(doc).join("a.txt")).unwrap();
            file.set_modified(SystemTime::now() - Duration::from_secs(minutes * 60)).unwrap();
        }
        remove_older(&opened, OPENED_FOR);
        assert!(!opened.join("old").exists());
        assert!(opened.join("new").join("a.txt").exists());
        remove_older(&opened.join("not there"), OPENED_FOR);
    }
}
