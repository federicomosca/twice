use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Write};
use std::panic;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

/// How the main window close button should behave.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum CloseBehavior {
    /// First close: ask the frontend (dialog).
    Ask,
    /// Hide to system tray; keep process alive.
    Background,
    /// Allow the window to close and exit the app.
    Quit,
}

impl CloseBehavior {
    fn from_mode(mode: &str) -> Self {
        match mode.trim().to_ascii_lowercase().as_str() {
            "background" => Self::Background,
            "quit" => Self::Quit,
            _ => Self::Ask,
        }
    }
}

struct AppCloseState {
    behavior: Mutex<CloseBehavior>,
    /// True while the first-close dialog is open (ignore repeat X clicks).
    pending_ask: Mutex<bool>,
}

impl Default for AppCloseState {
    fn default() -> Self {
        Self {
            behavior: Mutex::new(CloseBehavior::Ask),
            pending_ask: Mutex::new(false),
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn hide_main_window_inner(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

const DB_DUMP_FILE: &str = "twice.sqlite.v5.b64";
const WORKSPACES_DIR: &str = "workspaces";
const DEFAULT_WORKSPACE_ID: &str = "default";
const LOG_FILE: &str = "twice.log";
const MAX_LOG_BYTES: u64 = 2 * 1024 * 1024;

static LOG_PATH: Mutex<Option<PathBuf>> = Mutex::new(None);

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("create app data dir: {e}"))?;
    Ok(dir)
}

/// Sanitize workspace id for a folder name (uuid / default stay intact).
fn sanitize_workspace_id(workspace_id: &str) -> String {
    let trimmed = workspace_id.trim();
    if trimmed.is_empty() {
        return DEFAULT_WORKSPACE_ID.to_string();
    }
    let safe: String = trimmed
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .take(80)
        .collect();
    // “.” and “..” would be the folder of every vault, or the one above it.
    if safe.chars().all(|c| c == '.') {
        safe.replace('.', "_")
    } else {
        safe
    }
}

/// Per-workspace dump: `%APPDATA%\…\workspaces\<id>\twice.sqlite.v5.b64`
fn workspace_dump_path(app: &AppHandle, workspace_id: &str) -> Result<PathBuf, String> {
    let id = sanitize_workspace_id(workspace_id);
    let dir = app_data_dir(app)?.join(WORKSPACES_DIR).join(id);
    fs::create_dir_all(&dir).map_err(|e| format!("create workspace dir: {e}"))?;
    Ok(dir.join(DB_DUMP_FILE))
}

/// Legacy single-vault path (pre-multi-workspace).
fn legacy_dump_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(DB_DUMP_FILE))
}

fn log_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(LOG_FILE))
}

fn set_cached_log_path(path: PathBuf) {
    if let Ok(mut guard) = LOG_PATH.lock() {
        *guard = Some(path);
    }
}

fn cached_log_path() -> Option<PathBuf> {
    LOG_PATH.lock().ok().and_then(|g| g.clone())
}

fn trim_log_if_huge(path: &PathBuf) {
    let Ok(meta) = fs::metadata(path) else {
        return;
    };
    if meta.len() <= MAX_LOG_BYTES {
        return;
    }
    let Ok(data) = fs::read(path) else {
        return;
    };
    let keep = (MAX_LOG_BYTES / 2) as usize;
    if data.len() <= keep {
        return;
    }
    let start = data.len() - keep;
    let mut trimmed = b"--- twice.log truncated ---\n".to_vec();
    trimmed.extend_from_slice(&data[start..]);
    let _ = fs::write(path, trimmed);
}

fn write_log_line(path: &PathBuf, line: &str) {
    trim_log_if_huge(path);
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{line}");
    }
}

fn stamp_line(level: &str, message: &str) -> String {
    let now = chrono_lite_stamp();
    format!("[{now}] [{level}] {message}")
}

/// Lightweight UTC stamp without extra crates (YYYY-MM-DDTHH:MM:SSZ).
fn chrono_lite_stamp() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // Enough for crash triage; not a full calendar crate.
    format!("unix:{secs}")
}

fn append_log_to_path(path: &PathBuf, level: &str, message: &str) {
    write_log_line(path, &stamp_line(level, message));
}

fn append_log_for_app(app: &AppHandle, level: &str, message: &str) {
    if let Ok(path) = log_file_path(app) {
        set_cached_log_path(path.clone());
        append_log_to_path(&path, level, message);
    }
}

/// Absolute path to the local DB dump (survives app updates / reinstalls).
#[tauri::command]
fn get_data_dir(app: AppHandle) -> Result<String, String> {
    Ok(app_data_dir(&app)?.to_string_lossy().into_owned())
}

/// Absolute path to the crash/diagnostic log file.
#[tauri::command]
fn get_log_path(app: AppHandle) -> Result<String, String> {
    Ok(log_file_path(&app)?.to_string_lossy().into_owned())
}

/// Append one diagnostic line (JS errors, Tauri failures, etc.).
#[tauri::command]
fn append_log(app: AppHandle, level: String, message: String) -> Result<(), String> {
    let level = if level.trim().is_empty() {
        "INFO"
    } else {
        level.trim()
    };
    let msg = message.replace('\0', "");
    append_log_for_app(&app, level, &msg);
    Ok(())
}

/// `None` only when the file does not exist. A file that is there but cannot be
/// read (locked, damaged, empty) is an error: treating it as missing would start
/// a new vault and overwrite it.
fn read_dump_file(path: &Path) -> Result<Option<String>, String> {
    let data = match fs::read_to_string(path) {
        Ok(data) => data,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("read db dump: {e}")),
    };
    if data.trim().is_empty() {
        return Err("read db dump: the file is empty".into());
    }
    Ok(Some(data))
}

/// Write next to the target and rename, so a failed write keeps the old file.
fn write_dump_file(path: &Path, data: &str) -> Result<(), String> {
    let tmp = path.with_extension("b64.tmp");
    File::create(&tmp)
        .and_then(|mut file| {
            file.write_all(data.as_bytes())?;
            // On disk before it replaces the old one, or a power cut loses both.
            file.sync_all()
        })
        .map_err(|e| format!("write db dump temp: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("replace db dump: {e}"))
}

/// Load the sql.js base64 dump for a workspace (falls back to legacy root dump for `default`).
#[tauri::command]
fn load_db_dump(app: AppHandle, workspace_id: String) -> Result<Option<String>, String> {
    let path = workspace_dump_path(&app, &workspace_id)?;
    if let Some(data) = read_dump_file(&path)? {
        return Ok(Some(data));
    }
    // Migrate: first open of default workspace still finds the old single-file vault.
    let id = sanitize_workspace_id(&workspace_id);
    if id == DEFAULT_WORKSPACE_ID {
        return read_dump_file(&legacy_dump_path(&app)?);
    }
    Ok(None)
}

/// Persist the sql.js base64 dump under the workspace folder in AppData.
#[tauri::command]
fn save_db_dump(app: AppHandle, data: String, workspace_id: String) -> Result<(), String> {
    let live = app.state::<LiveCopyState>();
    let _vault_file = lock(&live.vault_file);
    write_dump_file(&workspace_dump_path(&app, &workspace_id)?, &data)?;
    if sanitize_workspace_id(&workspace_id) == DEFAULT_WORKSPACE_ID {
        // The vault is saved: this is tried again at the next save.
        if let Err(e) = remove_legacy_dump(&app) {
            append_log_for_app(&app, "WARN", &e);
        }
    }
    Ok(())
}

/// The single-vault file of older versions: a stale, maybe readable copy once
/// the default vault has its own.
fn remove_legacy_dump(app: &AppHandle) -> Result<(), String> {
    match fs::remove_file(legacy_dump_path(app)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(format!("remove legacy dump: {e}")),
        _ => Ok(()),
    }
}

/// Delete a workspace vault folder under AppData (and legacy root dump for `default`).
#[tauri::command]
fn delete_db_dump(app: AppHandle, workspace_id: String) -> Result<(), String> {
    let id = sanitize_workspace_id(&workspace_id);
    let dir = app_data_dir(&app)?.join(WORKSPACES_DIR).join(&id);
    remove_opened_documents(&app);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("remove workspace dir: {e}"))?;
    }
    if id == DEFAULT_WORKSPACE_ID {
        remove_legacy_dump(&app)?;
    }
    Ok(())
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Sanitize a download filename (no path separators / traversal).
fn sanitize_export_filename(filename: &str) -> String {
    let base = std::path::Path::new(filename)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .trim();
    let safe: String = base
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0' => '_',
            _ => c,
        })
        .take(180)
        .collect();
    if safe.is_empty() || safe == "." || safe == ".." {
        "twice-export.b64".to_string()
    } else {
        safe
    }
}

fn downloads_or_exports_dir(app: &AppHandle) -> Result<PathBuf, String> {
    match app.path().download_dir() {
        Ok(dir) => {
            fs::create_dir_all(&dir).map_err(|e| format!("create download dir: {e}"))?;
            Ok(dir)
        }
        Err(_) => {
            let dir = app_data_dir(app)?.join("exports");
            fs::create_dir_all(&dir).map_err(|e| format!("create exports dir: {e}"))?;
            Ok(dir)
        }
    }
}

/// Write an export file under Downloads (fallback: AppData/exports). Returns absolute path.
#[tauri::command]
fn save_export_file(app: AppHandle, filename: String, content: String) -> Result<String, String> {
    let name = sanitize_export_filename(&filename);
    let path = downloads_or_exports_dir(&app)?.join(&name);
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(".tmp");
    let tmp = PathBuf::from(tmp_os);
    fs::write(&tmp, content.as_bytes()).map_err(|e| format!("write export temp: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("replace export file: {e}"))?;
    Ok(path.to_string_lossy().into_owned())
}

/// Like `save_export_file`, for files that are not text.
#[tauri::command]
fn save_export_bytes(app: AppHandle, filename: String, content: Vec<u8>) -> Result<String, String> {
    let name = sanitize_export_filename(&filename);
    let path = downloads_or_exports_dir(&app)?.join(&name);
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(".tmp");
    let tmp = PathBuf::from(tmp_os);
    fs::write(&tmp, &content).map_err(|e| format!("write export temp: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("replace export file: {e}"))?;
    Ok(path.to_string_lossy().into_owned())
}

/// Write a vault backup and keep only the newest `keep` copies of that vault.
/// `folder` empty → `<app data>/backups/<workspace>`. Returns the absolute path written.
/// Copies are matched by `prefix` + a `.b64` / `.twiceenc.json` (or the older `.mtcoenc.json`) extension, so other
/// files in a user-chosen folder are never touched.
#[tauri::command]
fn save_backup_file(
    app: AppHandle,
    workspace_id: String,
    filename: String,
    content: String,
    folder: String,
    prefix: String,
    keep: u32,
) -> Result<String, String> {
    let dir = if folder.trim().is_empty() {
        app_data_dir(&app)?
            .join("backups")
            .join(sanitize_workspace_id(&workspace_id))
    } else {
        normalize_local_path(&folder)
    };
    // A chosen folder is created only when the user confirms it in Settings: one
    // that disappears later usually means a drive that is not connected.
    if folder.trim().is_empty() {
        fs::create_dir_all(&dir).map_err(|e| format!("create backup dir: {e}"))?;
    } else if !dir.is_dir() {
        return Err(format!("folder not found: {}", dir.display()));
    }

    let name = sanitize_export_filename(&filename);
    let path = dir.join(&name);
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(".tmp");
    let tmp = PathBuf::from(tmp_os);
    fs::write(&tmp, content.as_bytes()).map_err(|e| format!("write backup temp: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("replace backup file: {e}"))?;

    let prefix = sanitize_export_filename(&prefix);
    let mut copies: Vec<String> = fs::read_dir(&dir)
        .map_err(|e| format!("read backup dir: {e}"))?
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.path().is_file())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|n| {
            n.starts_with(&prefix)
                && (n.ends_with(".b64")
                    || n.ends_with(".twiceenc.json")
                    || n.ends_with(".mtcoenc.json"))
        })
        .collect();
    // Names carry a sortable timestamp: newest first.
    copies.sort_by(|a, b| b.cmp(a));
    for old in copies.into_iter().skip(keep.max(1) as usize) {
        let _ = fs::remove_file(dir.join(old));
    }
    Ok(path.to_string_lossy().into_owned())
}

/// "ok", "missing", "file" or "relative", for a folder typed in Settings.
fn folder_state_of(path: &str) -> &'static str {
    let dir = normalize_local_path(path);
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

#[tauri::command(async)]
fn folder_state(path: String) -> &'static str {
    folder_state_of(&path)
}

#[tauri::command(async)]
fn create_folder(path: String) -> Result<(), String> {
    if folder_state_of(&path) == "relative" {
        return Err("enter the full path of the folder".into());
    }
    fs::create_dir_all(normalize_local_path(&path)).map_err(|e| format!("create folder: {e}"))
}

/// Dated backups in `dir` that are encrypted (or readable), except `keep_path`.
fn backup_copies_in(dir: &Path, prefix: &str, encrypted: bool, keep_path: &str) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| path.is_file() && path.to_string_lossy() != keep_path)
        .filter(|path| {
            path.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
                let is_encrypted = n.ends_with(".twiceenc.json") || n.ends_with(".mtcoenc.json");
                n.starts_with(prefix) && (is_encrypted || n.ends_with(".b64")) && is_encrypted == encrypted
            })
        })
        .collect()
}

/// List (or delete) the dated backups of a vault, in the default folder and in
/// the chosen one. The live backup has another name and is not touched.
#[tauri::command(async)]
fn vault_backups(
    app: AppHandle,
    workspace_id: String,
    folder: String,
    prefix: String,
    encrypted: bool,
    keep_path: String,
    remove: bool,
) -> Result<Vec<String>, String> {
    let prefix = sanitize_export_filename(&prefix);
    let mut dirs = vec![app_data_dir(&app)?
        .join("backups")
        .join(sanitize_workspace_id(&workspace_id))];
    if !folder.trim().is_empty() {
        let chosen = normalize_local_path(&folder);
        if !dirs.contains(&chosen) {
            dirs.push(chosen);
        }
    }
    let mut found = Vec::new();
    for dir in dirs {
        for path in backup_copies_in(&dir, &prefix, encrypted, &keep_path) {
            if remove {
                fs::remove_file(&path)
                    .map_err(|e| format!("delete backup {}: {e}", path.display()))?;
            }
            found.push(path.to_string_lossy().into_owned());
        }
    }
    Ok(found)
}

/// Documents opened from a vault are written out in clear: remove them. A file
/// still open in another app stays until the next launch or quit.
fn remove_opened_documents(app: &AppHandle) {
    if let Ok(dir) = app_data_dir(app) {
        let _ = fs::remove_dir_all(dir.join("opened-docs"));
    }
}

#[tauri::command]
fn clear_opened_documents(app: AppHandle) {
    remove_opened_documents(&app);
}

/// When to ask the page to lock the vault.
#[derive(Default)]
struct AutoLockState {
    on_windows_lock: AtomicBool,
    /// 0 = never.
    idle_minutes: AtomicU32,
}

#[tauri::command]
fn set_auto_lock(app: AppHandle, on_windows_lock: bool, idle_minutes: u32) {
    let state = app.state::<AutoLockState>();
    state.on_windows_lock.store(on_windows_lock, Ordering::Relaxed);
    state.idle_minutes.store(idle_minutes, Ordering::Relaxed);
}

/// Asks once when the session gets locked, and once when the idle time is
/// reached, not again until the PC is used.
#[derive(Default)]
struct LockWatch {
    was_locked: bool,
    was_idle: bool,
}

impl LockWatch {
    fn step(&mut self, on_lock: bool, minutes: u32, locked: bool, idle_secs: u64) -> bool {
        let idle = minutes > 0 && idle_secs >= u64::from(minutes) * 60;
        let due = (on_lock && locked && !self.was_locked) || (idle && !self.was_idle);
        self.was_locked = locked;
        self.was_idle = idle;
        due
    }
}

#[cfg(windows)]
mod session {
    #[repr(C)]
    struct LastInputInfo {
        size: u32,
        time: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetLastInputInfo(info: *mut LastInputInfo) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount() -> u32;
    }

    #[link(name = "wtsapi32")]
    extern "system" {
        fn WTSQuerySessionInformationW(
            server: *mut core::ffi::c_void,
            session: u32,
            class: i32,
            buffer: *mut *mut u8,
            bytes: *mut u32,
        ) -> i32;
        fn WTSFreeMemory(memory: *mut u8);
    }

    /// Seconds since the last keyboard or mouse input, anywhere in Windows.
    pub fn idle_seconds() -> u64 {
        let mut info = LastInputInfo {
            size: std::mem::size_of::<LastInputInfo>() as u32,
            time: 0,
        };
        // SAFETY: `info` is a valid LASTINPUTINFO with its size set.
        unsafe {
            if GetLastInputInfo(&mut info) == 0 {
                return 0;
            }
            u64::from(GetTickCount().wrapping_sub(info.time)) / 1000
        }
    }

    /// Whether the Windows session is locked; `None` when it cannot be told.
    pub fn is_locked() -> Option<bool> {
        const CURRENT_SESSION: u32 = u32::MAX;
        const SESSION_INFO_EX: i32 = 25;
        // WTSINFOEXW: Level, padding, SessionId, SessionState, SessionFlags.
        const FLAGS_OFFSET: usize = 16;
        let mut buffer: *mut u8 = std::ptr::null_mut();
        let mut bytes = 0u32;
        // SAFETY: Windows allocates `buffer` with `bytes` bytes; it is read
        // within that size and freed.
        unsafe {
            if WTSQuerySessionInformationW(
                std::ptr::null_mut(),
                CURRENT_SESSION,
                SESSION_INFO_EX,
                &mut buffer,
                &mut bytes,
            ) == 0
            {
                return None;
            }
            let flags = (bytes as usize >= FLAGS_OFFSET + 4)
                .then(|| buffer.add(FLAGS_OFFSET).cast::<i32>().read_unaligned());
            WTSFreeMemory(buffer);
            match flags {
                Some(0) => Some(true),
                Some(1) => Some(false),
                _ => None,
            }
        }
    }
}

#[cfg(windows)]
fn watch_for_auto_lock(app: AppHandle) {
    std::thread::spawn(move || {
        let mut watch = LockWatch::default();
        loop {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let state = app.state::<AutoLockState>();
            let due = watch.step(
                state.on_windows_lock.load(Ordering::Relaxed),
                state.idle_minutes.load(Ordering::Relaxed),
                session::is_locked().unwrap_or(false),
                session::idle_seconds(),
            );
            if due {
                if let Some(webview) = app.get_webview_window("main") {
                    let _ = webview
                        .eval("window.dispatchEvent(new CustomEvent('twice-lock-requested'));");
                }
            }
        }
    });
}

/// Where the live backup of a vault goes.
#[derive(Clone)]
struct LiveCopyTarget {
    folder: String,
    /// File name without extension.
    stem: String,
}

#[derive(Default)]
struct LiveCopyState {
    /// Saved changes not copied yet, by workspace; written on quit.
    pending: Mutex<HashMap<String, LiveCopyTarget>>,
    /// Held during a copy, so that quitting waits for it.
    copying: Mutex<()>,
    /// Held while the vault file is replaced or read for a copy: on Windows a
    /// file that is being read may not be replaceable.
    vault_file: Mutex<()>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

#[derive(serde::Serialize)]
struct LiveCopyResult {
    path: String,
    bytes: u64,
}

/// Write `data` as the live backup in `target`, replacing the previous one.
fn write_live_copy(data: &str, target: &LiveCopyTarget) -> Result<PathBuf, String> {
    if target.folder.trim().is_empty() {
        return Err("choose a folder for the live backup".into());
    }
    let dir = normalize_local_path(&target.folder);
    // Never create it: a missing folder usually means that the drive is not
    // connected, and a new folder there would not be synced.
    if !dir.is_dir() {
        return Err(format!("folder not found: {}", dir.display()));
    }
    const PLAIN: &str = "b64";
    const ENCRYPTED: &str = "twiceenc.json";
    // Base64 of the SQLite header, or the JSON of an encrypted vault.
    let (ext, other_ext) = if data.starts_with("U1FMaXRl") {
        (PLAIN, ENCRYPTED)
    } else if data.starts_with('{') {
        (ENCRYPTED, PLAIN)
    } else {
        return Err("the vault file is damaged: the previous copy was kept".into());
    };
    let stem = sanitize_export_filename(&target.stem);
    let path = dir.join(format!("{stem}.{ext}"));
    let unchanged = fs::metadata(&path).is_ok_and(|m| m.len() == data.len() as u64)
        && fs::read(&path).is_ok_and(|old| old == data.as_bytes());
    if !unchanged {
        let tmp = dir.join(format!("{stem}.{ext}.tmp"));
        let result = fs::write(&tmp, data.as_bytes())
            .map_err(|e| format!("write live backup: {e}"))
            .and_then(|()| {
                replace_with_retry(&tmp, &path).map_err(|e| format!("replace live backup: {e}"))
            });
        if let Err(e) = result {
            let _ = fs::remove_file(&tmp);
            return Err(e);
        }
    }
    // Encryption was turned on or off: do not leave the old form behind.
    let other = dir.join(format!("{stem}.{other_ext}"));
    if other.exists() {
        fs::remove_file(&other)
            .map_err(|e| format!("remove old live backup {}: {e}", other.display()))?;
    }
    Ok(path)
}

/// A sync client can hold the file for a moment while it uploads it.
fn replace_with_retry(from: &Path, to: &Path) -> std::io::Result<()> {
    for _ in 0..3 {
        if fs::rename(from, to).is_ok() {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(300));
    }
    fs::rename(from, to)
}

/// Copy the vault file as it is on disk, so an encrypted vault stays encrypted.
/// The caller holds `copying`.
fn copy_vault(
    app: &AppHandle,
    workspace_id: &str,
    target: &LiveCopyTarget,
) -> Result<LiveCopyResult, String> {
    let live = app.state::<LiveCopyState>();
    let source = app_data_dir(app)?
        .join(WORKSPACES_DIR)
        .join(sanitize_workspace_id(workspace_id))
        .join(DB_DUMP_FILE);
    let data = {
        let _vault_file = lock(&live.vault_file);
        read_dump_file(&source)?.ok_or("the vault file does not exist")?
    };
    let path = write_live_copy(&data, target)?;
    Ok(LiveCopyResult {
        path: path.to_string_lossy().into_owned(),
        bytes: data.len() as u64,
    })
}

/// Refresh the live backup of a vault. Off the main thread: the folder can be slow.
#[tauri::command(async)]
fn save_live_copy(
    app: AppHandle,
    workspace_id: String,
    folder: String,
    stem: String,
) -> Result<LiveCopyResult, String> {
    let live = app.state::<LiveCopyState>();
    let _copying = lock(&live.copying);
    // Taken before reading: a change saved from now on queues a new copy.
    lock(&live.pending).remove(&workspace_id);
    let target = LiveCopyTarget { folder, stem };
    let result = copy_vault(&app, &workspace_id, &target);
    if result.is_err() {
        lock(&live.pending).entry(workspace_id).or_insert(target);
    }
    result
}

/// Remember that a vault has changes to copy, in case the app quits first.
#[tauri::command]
fn queue_live_copy(app: AppHandle, workspace_id: String, folder: String, stem: String) {
    let live = app.state::<LiveCopyState>();
    lock(&live.pending).insert(workspace_id, LiveCopyTarget { folder, stem });
}

#[tauri::command]
fn cancel_live_copy(app: AppHandle, workspace_id: String) {
    lock(&app.state::<LiveCopyState>().pending).remove(&workspace_id);
}

/// On quit: wait for a running copy, then write the ones still queued.
fn finish_live_copies(app: &AppHandle) {
    let live = app.state::<LiveCopyState>();
    let _copying = lock(&live.copying);
    let pending = std::mem::take(&mut *lock(&live.pending));
    for (workspace_id, target) in pending {
        if let Err(e) = copy_vault(app, &workspace_id, &target) {
            append_log_for_app(app, "ERROR", &format!("live backup on quit: {e}"));
        }
    }
}

/// Team dashboard page waiting to be written to the shared folder.
#[derive(Clone)]
struct DashboardPage {
    folder: String,
    filename: String,
    content: String,
}

#[derive(Default)]
struct DashboardState {
    /// Latest page not written yet, by workspace; written on quit.
    pending: Mutex<HashMap<String, DashboardPage>>,
    /// Held during a write, so that quitting waits for it.
    writing: Mutex<()>,
}

/// Only files named like this are ever written or removed.
fn is_dashboard_name(name: &str) -> bool {
    name.starts_with("twice-dashboard-") && name.ends_with(".html")
}

fn write_dashboard_page(page: &DashboardPage) -> Result<PathBuf, String> {
    if page.folder.trim().is_empty() {
        return Err("choose the shared folder".into());
    }
    let dir = normalize_local_path(&page.folder);
    // Never create it: a new folder in the wrong place would not be shared.
    if !dir.is_dir() {
        return Err(format!("folder not found: {}", dir.display()));
    }
    let name = sanitize_export_filename(&page.filename);
    if !is_dashboard_name(&name) {
        return Err("invalid dashboard file name".into());
    }
    let path = dir.join(&name);
    let tmp = dir.join(format!("{name}.tmp"));
    let result = fs::write(&tmp, page.content.as_bytes())
        .and_then(|()| replace_with_retry(&tmp, &path));
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("write dashboard: {e}"));
    }
    Ok(path)
}

/// Gone is fine, but only if the folder is there: otherwise the drive may be
/// disconnected and the page still online.
fn remove_dashboard_page(path: &Path) -> Result<(), String> {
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
fn queue_dashboard(
    app: AppHandle,
    workspace_id: String,
    folder: String,
    filename: String,
    content: String,
) {
    let page = DashboardPage { folder, filename, content };
    lock(&app.state::<DashboardState>().pending).insert(workspace_id, page);
}

/// Write the queued page, if any. Off the main thread: the folder can be slow.
#[tauri::command(async)]
fn write_dashboard(app: AppHandle, workspace_id: String) -> Result<Option<String>, String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    let Some(page) = lock(&state.pending).remove(&workspace_id) else {
        return Ok(None);
    };
    match write_dashboard_page(&page) {
        Ok(path) => Ok(Some(path.to_string_lossy().into_owned())),
        Err(e) => {
            lock(&state.pending).entry(workspace_id).or_insert(page);
            Err(e)
        }
    }
}

#[tauri::command(async)]
fn remove_dashboard(app: AppHandle, workspace_id: String, path: String) -> Result<(), String> {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    let path = PathBuf::from(path);
    // Keep a page queued for another folder.
    lock(&state.pending).retain(|id, page| {
        *id != workspace_id
            || normalize_local_path(&page.folder).join(&page.filename) != path
    });
    remove_dashboard_page(&path)
}

/// On quit: write the pages still queued.
fn finish_dashboards(app: &AppHandle) {
    let state = app.state::<DashboardState>();
    let _writing = lock(&state.writing);
    for page in std::mem::take(&mut *lock(&state.pending)).into_values() {
        if let Err(e) = write_dashboard_page(&page) {
            append_log_for_app(app, "ERROR", &format!("dashboard on quit: {e}"));
        }
    }
}

/// Normalize a user-entered local path (quotes, file://, whitespace).
fn normalize_local_path(raw: &str) -> PathBuf {
    let mut s = raw.trim().to_string();
    if (s.starts_with('"') && s.ends_with('"')) || (s.starts_with('\'') && s.ends_with('\''))
    {
        s = s[1..s.len().saturating_sub(1)].trim().to_string();
    }
    if let Some(rest) = s.strip_prefix("file://") {
        // file:///C:/Users/... or file://server/share
        let rest = rest.trim_start_matches('/');
        #[cfg(target_os = "windows")]
        {
            if rest.len() >= 2 && rest.as_bytes()[1] == b':' {
                s = rest.to_string();
            } else {
                s = format!(r"\\{rest}");
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            s = format!("/{rest}");
        }
        if let Ok(decoded) = urlencoding_decode_path(&s) {
            s = decoded;
        }
    }
    #[cfg(target_os = "windows")]
    {
        s = s.replace('/', "\\");
    }
    PathBuf::from(s)
}

/// Minimal percent-decode for path segments (`%20` → space). Unknown sequences kept.
fn urlencoding_decode_path(input: &str) -> Result<String, ()> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let h = (bytes[i + 1] as char).to_digit(16);
            let l = (bytes[i + 2] as char).to_digit(16);
            if let (Some(h), Some(l)) = (h, l) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).map_err(|_| ())
}

fn strip_windows_verbatim(path_str: &str) -> String {
    path_str
        .strip_prefix(r"\\?\UNC\")
        .map(|rest| format!(r"\\{rest}"))
        .or_else(|| path_str.strip_prefix(r"\\?\").map(|s| s.to_string()))
        .unwrap_or_else(|| path_str.to_string())
}

/// Prefer an existing path: the target, else nearest existing parent folder.
fn resolve_existing_path(path: PathBuf) -> Result<(PathBuf, bool), String> {
    if path.as_os_str().is_empty() {
        return Err("empty path".into());
    }
    if path.exists() {
        let is_dir = path.is_dir();
        return Ok((path, is_dir));
    }
    let mut cursor = path.parent().map(PathBuf::from);
    while let Some(dir) = cursor {
        if dir.as_os_str().is_empty() {
            break;
        }
        if dir.exists() {
            return Ok((dir, true));
        }
        cursor = dir.parent().map(PathBuf::from);
    }
    Err(format!("path not found: {}", path.display()))
}

/// Reveal a file in the OS file manager (Explorer / Finder / folder open).
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    let path = normalize_local_path(&path);
    let (path, is_dir) = resolve_existing_path(path)?;

    #[cfg(target_os = "windows")]
    {
        let path_str = path
            .canonicalize()
            .unwrap_or_else(|_| path.clone())
            .to_string_lossy()
            .to_string();
        let path_str = strip_windows_verbatim(&path_str);
        // Explorer's `/select,` parser breaks on spaces unless the path is quoted
        // inside a single raw CreateProcess argument (common with Windows user dirs).
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("explorer");
        if is_dir {
            cmd.raw_arg(format!("\"{path_str}\""));
        } else {
            cmd.raw_arg(format!("/select,\"{path_str}\""));
        }
        cmd.spawn()
            .map_err(|e| format!("reveal in Explorer: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let _ = is_dir;
        std::process::Command::new("open")
            .args(["-R", &path.to_string_lossy()])
            .spawn()
            .map_err(|e| format!("reveal in Finder: {e}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let dir = if is_dir {
            path
        } else {
            path.parent()
                .map(PathBuf::from)
                .ok_or_else(|| "no parent directory".to_string())?
        };
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("open folder: {e}"))?;
        return Ok(());
    }

    #[allow(unreachable_code)]
    Err("reveal not supported on this platform".into())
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
    std::process::Command::new(opener)
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("{opener}: {e}"))
}

fn is_web_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("http://") || lower.starts_with("https://")
}

/// Open an http(s) URL in the system default browser.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let url = url.trim();
    if !is_web_url(url) {
        return Err("only http(s) URLs are allowed".into());
    }
    open_with_system(OsStr::new(url))
}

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

fn sanitize_document_filename(filename: &str) -> String {
    let safe = sanitize_export_filename(filename);
    if safe == "twice-export.b64" || safe == "mtco-export.b64" {
        "document".to_string()
    } else {
        safe
    }
}

fn sanitize_doc_cache_id(doc_id: &str) -> String {
    let safe: String = doc_id
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .take(80)
        .collect();
    if safe.is_empty() {
        "doc".to_string()
    } else {
        safe
    }
}

fn base64_value(c: u8) -> Result<u8, String> {
    match c {
        b'A'..=b'Z' => Ok(c - b'A'),
        b'a'..=b'z' => Ok(c - b'a' + 26),
        b'0'..=b'9' => Ok(c - b'0' + 52),
        b'+' => Ok(62),
        b'/' => Ok(63),
        _ => Err(format!("invalid base64 byte: {c}")),
    }
}

/// Standard base64 decode (no external crate — keeps the desktop lockfile stable).
fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let cleaned: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }
    if cleaned.len() % 4 != 0 {
        return Err("invalid base64 length".into());
    }

    let mut out = Vec::with_capacity(cleaned.len() / 4 * 3);
    let mut i = 0;
    while i < cleaned.len() {
        let mut vals = [0u8; 4];
        let mut pad = 0usize;
        for j in 0..4 {
            let c = cleaned[i + j];
            if c == b'=' {
                vals[j] = 0;
                pad += 1;
            } else {
                if pad > 0 {
                    return Err("invalid base64 padding".into());
                }
                vals[j] = base64_value(c)?;
            }
        }
        if pad > 2 {
            return Err("invalid base64 padding".into());
        }
        out.push((vals[0] << 2) | (vals[1] >> 4));
        if pad < 2 {
            out.push((vals[1] << 4) | (vals[2] >> 2));
        }
        if pad < 1 {
            out.push((vals[2] << 6) | vals[3]);
        }
        i += 4;
    }
    Ok(out)
}

/// Materialize a vault-stored document under AppData and open it with the OS default app.
/// A file that would run is shown in its folder instead: returns whether it was opened.
#[tauri::command]
fn open_vault_document(
    app: AppHandle,
    filename: String,
    content_b64: String,
    doc_id: Option<String>,
) -> Result<bool, String> {
    let bytes = decode_base64(&content_b64)?;
    if bytes.is_empty() {
        return Err("empty document content".into());
    }

    let name = sanitize_document_filename(&filename);
    let cache_key = doc_id
        .as_deref()
        .map(sanitize_doc_cache_id)
        .unwrap_or_else(|| "doc".to_string());
    let dir = app_data_dir(&app)?.join("opened-docs").join(cache_key);
    fs::create_dir_all(&dir).map_err(|e| format!("create opened-docs dir: {e}"))?;
    let path = dir.join(&name);
    fs::write(&path, &bytes).map_err(|e| format!("write opened document: {e}"))?;
    if is_runnable(&name) {
        reveal_path(path.to_string_lossy().into_owned())?;
        return Ok(false);
    }
    open_with_system(path.as_os_str())?;
    Ok(true)
}

#[cfg(windows)]
const OPEN_AT_LOGIN_VALUE: &str = "TWICE";
#[cfg(windows)]
const HKCU_RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

#[cfg(windows)]
fn current_exe_quoted() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?;
    let mut s = exe.to_string_lossy().into_owned();
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        s = rest.to_string();
    }
    Ok(format!("\"{s}\""))
}

#[cfg(windows)]
fn reg_no_window(args: &[&str]) -> Result<std::process::Output, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("reg")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("reg: {e}"))
}

/// Enable or disable HKCU Run so TWICE starts at Windows login.
#[cfg(windows)]
fn set_hkcu_run(enable: bool) -> Result<(), String> {
    if enable {
        let exe = current_exe_quoted()?;
        let out = reg_no_window(&[
            "add",
            HKCU_RUN_KEY,
            "/v",
            OPEN_AT_LOGIN_VALUE,
            "/t",
            "REG_SZ",
            "/d",
            &exe,
            "/f",
        ])?;
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            let err = err.trim();
            return Err(if err.is_empty() {
                "enable open-at-login failed".into()
            } else {
                format!("enable open-at-login: {err}")
            });
        }
        return Ok(());
    }
    // Missing value is already off.
    let _ = reg_no_window(&["delete", HKCU_RUN_KEY, "/v", OPEN_AT_LOGIN_VALUE, "/f"]);
    Ok(())
}

/// Open TWICE when this Windows user signs in (HKCU Run).
#[tauri::command]
fn set_open_at_login(enable: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        return set_hkcu_run(enable);
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Ok(())
    }
}

/// Sync close preference from the webview (`ask` | `background` | `quit`).
#[tauri::command]
fn set_close_behavior(app: AppHandle, mode: String) -> Result<(), String> {
    let state = app.state::<AppCloseState>();
    let next = CloseBehavior::from_mode(&mode);
    if let Ok(mut guard) = state.behavior.lock() {
        *guard = next;
    }
    if next != CloseBehavior::Ask {
        if let Ok(mut pending) = state.pending_ask.lock() {
            *pending = false;
        }
    }
    Ok(())
}

/// Clear the in-flight first-close ask (Cancel / Escape).
#[tauri::command]
fn clear_close_ask(app: AppHandle) -> Result<(), String> {
    let state = app.state::<AppCloseState>();
    if let Ok(mut pending) = state.pending_ask.lock() {
        *pending = false;
    }
    Ok(())
}

/// Hide the main window; process stays alive for the system tray.
#[tauri::command]
fn hide_main_window(app: AppHandle) -> Result<(), String> {
    let state = app.state::<AppCloseState>();
    if let Ok(mut pending) = state.pending_ask.lock() {
        *pending = false;
    }
    hide_main_window_inner(&app);
    Ok(())
}

/// Let the page save the latest changes: it answers with `quit_app`. Quit anyway
/// when it does not, for example because it never loaded.
fn request_quit(app: &AppHandle) {
    if let Some(webview) = app.get_webview_window("main") {
        let _ = webview.eval("window.dispatchEvent(new CustomEvent('twice-quit-requested'));");
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(10));
        app.exit(0);
    });
}

/// Fully quit (tray + windows).
#[tauri::command]
fn quit_app(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

/// Timer badge on the Windows taskbar icon. Other platforms / missing window: no-op.
/// Red dot while recording/running, orange while paused, nothing otherwise.
/// It has to be a native overlay (always bottom-right): when the app is pinned the
/// taskbar shows the shortcut icon, so a dot drawn in the window icon is never seen.
#[tauri::command]
fn set_timer_taskbar_overlay(app: AppHandle, state: String) -> Result<(), String> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    #[cfg(windows)]
    {
        use tauri::image::Image;

        // Overlays are 16px at 100% scaling.
        let scale = window.scale_factor().unwrap_or(1.0);
        macro_rules! dot {
            ($name:literal) => {
                if scale <= 1.0 {
                    &include_bytes!(concat!("../icons/taskbar/dot-", $name, "-16.png"))[..]
                } else if scale <= 1.5 {
                    &include_bytes!(concat!("../icons/taskbar/dot-", $name, "-24.png"))[..]
                } else {
                    &include_bytes!(concat!("../icons/taskbar/dot-", $name, "-32.png"))[..]
                }
            };
        }
        let bytes = match state.trim() {
            "running" => Some(dot!("recording")),
            "paused" => Some(dot!("paused")),
            _ => None,
        };
        let icon = bytes
            .map(Image::from_bytes)
            .transpose()
            .map_err(|e| format!("timer badge: {e}"))?;
        window
            .set_overlay_icon(icon)
            .map_err(|e| format!("set_overlay_icon: {e}"))?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = (window, state);
        Ok(())
    }
}

/// Flash the Windows taskbar button a fixed number of times (default 5).
/// Taskbar only (`FLASHW_TRAY`) — no OS notification toast. Other platforms: no-op.
#[tauri::command]
fn flash_taskbar_icon(app: AppHandle, times: Option<u32>) -> Result<(), String> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let count = times.unwrap_or(5).clamp(1, 20);
    #[cfg(windows)]
    {
        flash_taskbar_tray(&window, count)?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = (window, count);
        Ok(())
    }
}

/// Set both window icons, once at startup. Tauri only sets the small one, while
/// the taskbar asks for the big one first.
#[cfg(windows)]
fn set_window_icons(window: &tauri::WebviewWindow) -> Result<(), String> {
    const WM_SETICON: u32 = 0x0080;
    const ICON_SMALL: usize = 0;
    const ICON_BIG: usize = 1;
    const ICON_VERSION: u32 = 0x0003_0000;

    #[link(name = "user32")]
    extern "system" {
        fn CreateIconFromResourceEx(
            bits: *const u8,
            len: u32,
            is_icon: i32,
            version: u32,
            width: i32,
            height: i32,
            flags: u32,
        ) -> isize;
        fn SendMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
    }

    // Taskbar icons are 24px at 100% scaling.
    let scale = window.scale_factor().unwrap_or(1.0);
    let (size, bytes) = if scale <= 1.0 {
        (24, &include_bytes!("../icons/taskbar/idle-24.png")[..])
    } else if scale <= 1.5 {
        (36, &include_bytes!("../icons/taskbar/idle-36.png")[..])
    } else {
        (48, &include_bytes!("../icons/taskbar/idle-48.png")[..])
    };

    let hwnd = window.hwnd().map_err(|e| format!("hwnd: {e}"))?.0 as isize;
    // The window keeps using the handle, so it is never destroyed.
    unsafe {
        let icon = CreateIconFromResourceEx(
            bytes.as_ptr(),
            bytes.len() as u32,
            1,
            ICON_VERSION,
            size,
            size,
            0,
        );
        if icon == 0 {
            return Err(format!("create icon: {}", std::io::Error::last_os_error()));
        }
        SendMessageW(hwnd, WM_SETICON, ICON_SMALL, icon);
        SendMessageW(hwnd, WM_SETICON, ICON_BIG, icon);
    }
    Ok(())
}

#[cfg(windows)]
fn flash_taskbar_tray(window: &tauri::WebviewWindow, count: u32) -> Result<(), String> {
    use std::mem::size_of;

    /// Matches `FLASHWINFO` from winuser.h (Win64: HWND is pointer-sized).
    #[repr(C)]
    struct Flashwinfo {
        cb_size: u32,
        hwnd: isize,
        dw_flags: u32,
        u_count: u32,
        dw_timeout: u32,
    }

    const FLASHW_TRAY: u32 = 0x0000_0002;

    #[link(name = "user32")]
    extern "system" {
        fn FlashWindowEx(pfwi: *const Flashwinfo) -> i32;
    }

    let hwnd = window.hwnd().map_err(|e| format!("hwnd: {e}"))?;
    let info = Flashwinfo {
        cb_size: size_of::<Flashwinfo>() as u32,
        hwnd: hwnd.0 as isize,
        dw_flags: FLASHW_TRAY,
        u_count: count,
        dw_timeout: 0,
    };
    // Return value is prior flash state, not success/failure.
    unsafe {
        let _ = FlashWindowEx(&info);
    }
    Ok(())
}

/// Copy a folder tree. `strict` stops at the first error; otherwise files that
/// cannot be copied (e.g. locked by a running app) are skipped.
#[cfg(windows)]
fn copy_dir_all(src: &std::path::Path, dst: &std::path::Path, strict: bool) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        let result = if entry.file_type()?.is_dir() {
            copy_dir_all(&from, &to, strict)
        } else {
            fs::copy(&from, &to).map(|_| ())
        };
        if let Err(e) = result {
            if strict {
                return Err(e);
            }
        }
    }
    Ok(())
}

/// The app identifier changed from `com.federicomosca.mtco` to `it.dogs.twice`,
/// which moves the data folders. Copy (never move) the old ones once, before the
/// window opens: vault files in %APPDATA% and the webview profile (workspace
/// registry, preferences) in %LOCALAPPDATA%. The old folders stay as a backup.
#[cfg(windows)]
fn migrate_legacy_identifier_data() {
    const OLD: &str = "com.federicomosca.mtco";
    const NEW: &str = "it.dogs.twice";
    for (var, strict) in [("APPDATA", true), ("LOCALAPPDATA", false)] {
        let Some(base) = std::env::var_os(var).map(PathBuf::from) else {
            continue;
        };
        let (old, new) = (base.join(OLD), base.join(NEW));
        if !old.is_dir() || new.exists() {
            continue;
        }
        // Copy next to the target and rename at the end, so a failed copy never
        // leaves a half-filled data folder that would be taken as the real one.
        let tmp = base.join(format!("{NEW}.migrating"));
        let _ = fs::remove_dir_all(&tmp);
        if copy_dir_all(&old, &tmp, strict).is_ok() {
            let _ = fs::rename(&tmp, &new);
        } else {
            let _ = fs::remove_dir_all(&tmp);
        }
    }
}

/// The vault dump files used to be called `mtco.sqlite.v5.b64`.
#[cfg(windows)]
fn rename_legacy_dump_files() {
    let Some(base) = std::env::var_os("APPDATA").map(PathBuf::from) else {
        return;
    };
    let root = base.join("it.dogs.twice");
    let mut dirs = vec![root.clone()];
    if let Ok(entries) = fs::read_dir(root.join(WORKSPACES_DIR)) {
        for entry in entries.flatten() {
            if entry.path().is_dir() {
                dirs.push(entry.path());
            }
        }
    }
    for dir in dirs {
        let old = dir.join("mtco.sqlite.v5.b64");
        let new = dir.join(DB_DUMP_FILE);
        if old.is_file() && !new.exists() {
            let _ = fs::rename(&old, &new);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    {
        migrate_legacy_identifier_data();
        rename_legacy_dump_files();
    }
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .manage(AppCloseState::default())
        .manage(LiveCopyState::default())
        .manage(AutoLockState::default())
        .manage(DashboardState::default())
        .invoke_handler(tauri::generate_handler![
            get_data_dir,
            get_log_path,
            append_log,
            load_db_dump,
            save_db_dump,
            delete_db_dump,
            get_app_version,
            save_export_file,
            save_export_bytes,
            save_backup_file,
            folder_state,
            create_folder,
            vault_backups,
            clear_opened_documents,
            set_auto_lock,
            save_live_copy,
            queue_live_copy,
            cancel_live_copy,
            queue_dashboard,
            write_dashboard,
            remove_dashboard,
            reveal_path,
            open_url,
            open_vault_document,
            set_timer_taskbar_overlay,
            flash_taskbar_icon,
            set_open_at_login,
            set_close_behavior,
            clear_close_ask,
            hide_main_window,
            quit_app
        ])
        .setup(|app| {
            #[cfg(desktop)]
            {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;

                use tauri::menu::{Menu, MenuItem};
                use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

                let show_i =
                    MenuItem::with_id(app, "show", "Open TWICE", true, None::<&str>)?;
                let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

                if let Some(icon) = app.default_window_icon().cloned() {
                    TrayIconBuilder::with_id("main-tray")
                        .icon(icon)
                        .tooltip("TWICE")
                        .menu(&menu)
                        .show_menu_on_left_click(false)
                        .on_menu_event(|app, event| match event.id.as_ref() {
                            "show" => show_main_window(app),
                            "quit" => request_quit(app),
                            _ => {}
                        })
                        .on_tray_icon_event(|tray, event| {
                            if let TrayIconEvent::Click {
                                button: MouseButton::Left,
                                button_state: MouseButtonState::Up,
                                ..
                            } = event
                            {
                                show_main_window(tray.app_handle());
                            }
                        })
                        .build(app)?;
                } else {
                    append_log_for_app(
                        app.handle(),
                        "WARN",
                        "Tray icon skipped — no default window icon",
                    );
                }
            }

            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                if let Err(e) = set_window_icons(&window) {
                    append_log_for_app(app.handle(), "WARN", &format!("taskbar icon: {e}"));
                }
            }

            let handle = app.handle().clone();
            #[cfg(windows)]
            watch_for_auto_lock(handle.clone());
            // Left behind by a crash.
            remove_opened_documents(&handle);
            if let Ok(path) = log_file_path(&handle) {
                set_cached_log_path(path.clone());
                append_log_to_path(
                    &path,
                    "INFO",
                    &format!(
                        "TWICE {} starting (log={})",
                        env!("CARGO_PKG_VERSION"),
                        path.display()
                    ),
                );
            }

            let panic_handle = handle.clone();
            panic::set_hook(Box::new(move |info| {
                let location = info
                    .location()
                    .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
                    .unwrap_or_else(|| "unknown".into());
                let payload = if let Some(s) = info.payload().downcast_ref::<&str>() {
                    (*s).to_string()
                } else if let Some(s) = info.payload().downcast_ref::<String>() {
                    s.clone()
                } else {
                    "Box<Any>".into()
                };
                let line = format!("PANIC at {location}: {payload}");
                if let Some(path) = cached_log_path() {
                    append_log_to_path(&path, "PANIC", &line);
                } else {
                    append_log_for_app(&panic_handle, "PANIC", &line);
                }
            }));

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            let WindowEvent::CloseRequested { api, .. } = event else {
                return;
            };
            let app = window.app_handle();
            let state = app.state::<AppCloseState>();
            let behavior = state
                .behavior
                .lock()
                .map(|g| *g)
                .unwrap_or(CloseBehavior::Ask);

            match behavior {
                CloseBehavior::Quit => {
                    // Explicit exit so a live tray cannot keep the process around.
                    api.prevent_close();
                    request_quit(&app);
                }
                CloseBehavior::Background => {
                    api.prevent_close();
                    hide_main_window_inner(&app);
                }
                CloseBehavior::Ask => {
                    api.prevent_close();
                    let already = state
                        .pending_ask
                        .lock()
                        .map(|g| *g)
                        .unwrap_or(false);
                    if already {
                        return;
                    }
                    if let Ok(mut pending) = state.pending_ask.lock() {
                        *pending = true;
                    }
                    if let Some(webview) = app.get_webview_window("main") {
                        let _ = webview.eval(
                            "window.dispatchEvent(new CustomEvent('twice-close-requested'));",
                        );
                    }
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { .. } = event {
            append_log_for_app(app_handle, "INFO", "Exit requested");
        }
        if let RunEvent::Exit = event {
            finish_live_copies(app_handle);
            finish_dashboards(app_handle);
            remove_opened_documents(app_handle);
            append_log_for_app(app_handle, "INFO", "Exited");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Empty folder for one test; returns the vault file path inside it.
    fn vault_path(test: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("twice-{test}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir.join(DB_DUMP_FILE)
    }

    #[test]
    fn vault_id_never_leaves_its_folder() {
        assert_eq!(sanitize_workspace_id(""), DEFAULT_WORKSPACE_ID);
        assert_eq!(sanitize_workspace_id("."), "_");
        assert_eq!(sanitize_workspace_id(" .. "), "__");
        assert_eq!(sanitize_workspace_id("../a"), ".._a");
        assert_eq!(sanitize_workspace_id("3f2a-9c.1"), "3f2a-9c.1");
    }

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

    #[test]
    fn auto_lock_asks_once_per_event() {
        let mut watch = LockWatch::default();
        assert!(!watch.step(true, 1, false, 30));
        assert!(watch.step(true, 1, false, 60));
        assert!(!watch.step(true, 1, false, 90));
        assert!(!watch.step(true, 1, false, 0));
        assert!(watch.step(true, 1, true, 0));
        assert!(!watch.step(true, 1, true, 5));
        assert!(!LockWatch::default().step(false, 0, true, 9999));
    }

    #[cfg(windows)]
    #[test]
    fn session_state_can_be_read() {
        assert!(session::is_locked().is_some());
    }

    #[test]
    fn folder_state_tells_missing_from_wrong() {
        let file = vault_path("folder-state");
        let dir = file.parent().unwrap();
        fs::write(&file, "x").unwrap();
        assert_eq!(folder_state_of(&dir.to_string_lossy()), "ok");
        assert_eq!(folder_state_of(&dir.join("nope").to_string_lossy()), "missing");
        assert_eq!(folder_state_of(&file.to_string_lossy()), "file");
        assert_eq!(folder_state_of("backups"), "relative");
    }

    #[test]
    fn backup_copies_are_matched_by_vault_and_encryption() {
        let dir = vault_path("copies").parent().unwrap().to_path_buf();
        for name in ["v-1.b64", "v-2.twiceenc.json", "v-3.twiceenc.json", "other-1.b64", "v-note.txt"] {
            fs::write(dir.join(name), "x").unwrap();
        }
        assert_eq!(backup_copies_in(&dir, "v-", false, ""), vec![dir.join("v-1.b64")]);
        let kept = dir.join("v-3.twiceenc.json");
        assert_eq!(
            backup_copies_in(&dir, "v-", true, &kept.to_string_lossy()),
            vec![dir.join("v-2.twiceenc.json")]
        );
    }

    #[test]
    fn missing_file_is_a_first_launch() {
        assert_eq!(read_dump_file(&vault_path("missing")), Ok(None));
    }

    #[test]
    fn saved_file_reads_back() {
        let path = vault_path("saved");
        write_dump_file(&path, "old").unwrap();
        write_dump_file(&path, "new").unwrap();
        assert_eq!(read_dump_file(&path), Ok(Some("new".into())));
    }

    #[test]
    fn empty_or_damaged_file_is_an_error() {
        let path = vault_path("damaged");
        for content in [&b""[..], b"\n", b"\xff\xfe"] {
            fs::write(&path, content).unwrap();
            assert!(read_dump_file(&path).is_err());
        }
    }

    #[test]
    fn failed_write_is_an_error_and_keeps_the_old_file() {
        let path = vault_path("failed-write");
        write_dump_file(&path, "good").unwrap();
        // A folder in place of the temporary file makes the write fail.
        fs::create_dir(path.with_extension("b64.tmp")).unwrap();
        assert!(write_dump_file(&path, "next").is_err());
        assert_eq!(read_dump_file(&path), Ok(Some("good".into())));
    }

    const PLAIN_DATA: &str = "U1FMaXRlIGZvcm1hdCAz";
    const ENCRYPTED_DATA: &str = r#"{"magic":"x"}"#;

    /// Empty folder with a live backup target in it.
    fn live_target(test: &str) -> (PathBuf, LiveCopyTarget) {
        let dir = vault_path(test).parent().unwrap().to_path_buf();
        let target = LiveCopyTarget {
            folder: dir.to_string_lossy().into_owned(),
            stem: "twice-live-copy-vault-1a2b3c4d".into(),
        };
        (dir, target)
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn live_copy_replaces_only_itself() {
        let (dir, target) = live_target("live-replace");
        let dated = "twice.vault.default.sqlite.v5-2026-12-21-1432.b64";
        fs::write(dir.join(dated), "backup").unwrap();
        write_live_copy(PLAIN_DATA, &target).unwrap();
        let newer = format!("{PLAIN_DATA}AAAA");
        let path = write_live_copy(&newer, &target).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), newer);
        assert_eq!(names(&dir), ["twice-live-copy-vault-1a2b3c4d.b64", dated]);
    }

    #[test]
    fn encrypting_the_vault_removes_the_readable_live_copy() {
        let (dir, target) = live_target("live-encrypted");
        write_live_copy(PLAIN_DATA, &target).unwrap();
        let path = write_live_copy(ENCRYPTED_DATA, &target).unwrap();
        assert_eq!(fs::read_to_string(path).unwrap(), ENCRYPTED_DATA);
        assert_eq!(names(&dir), ["twice-live-copy-vault-1a2b3c4d.twiceenc.json"]);
    }

    #[test]
    fn failed_live_copy_is_an_error_and_keeps_the_old_one() {
        let (dir, target) = live_target("live-failed");
        let path = write_live_copy(PLAIN_DATA, &target).unwrap();
        assert!(write_live_copy("damaged", &target).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), PLAIN_DATA);

        // Missing folder: reported, not created.
        let gone = dir.join("not-connected");
        let folder = gone.to_string_lossy().into_owned();
        let missing = LiveCopyTarget { folder, ..target.clone() };
        assert!(write_live_copy(PLAIN_DATA, &missing).is_err());
        assert!(!gone.exists());

        let unset = LiveCopyTarget { folder: " ".into(), ..target };
        assert!(write_live_copy(PLAIN_DATA, &unset).is_err());
    }

    #[test]
    fn dashboard_is_replaced_and_removed() {
        let dir = vault_path("dashboard").parent().unwrap().to_path_buf();
        let mut page = DashboardPage {
            folder: dir.to_string_lossy().into_owned(),
            filename: "twice-dashboard-1a2b3c4d.html".into(),
            content: "old".into(),
        };
        write_dashboard_page(&page).unwrap();
        page.content = "new".into();
        let path = write_dashboard_page(&page).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        assert_eq!(names(&dir), ["twice-dashboard-1a2b3c4d.html"]);
        remove_dashboard_page(&path).unwrap();
        remove_dashboard_page(&path).unwrap();
        assert!(names(&dir).is_empty());
    }

    #[test]
    fn dashboard_never_touches_other_files_or_missing_folders() {
        let dir = vault_path("dashboard-other").parent().unwrap().to_path_buf();
        let other = dir.join("report.html");
        fs::write(&other, "mine").unwrap();
        assert!(remove_dashboard_page(&other).is_err());
        let mut page = DashboardPage {
            folder: dir.to_string_lossy().into_owned(),
            filename: "report.html".into(),
            content: "x".into(),
        };
        assert!(write_dashboard_page(&page).is_err());
        assert_eq!(fs::read_to_string(&other).unwrap(), "mine");

        let gone = dir.join("not-connected");
        page.folder = gone.to_string_lossy().into_owned();
        page.filename = "twice-dashboard-1.html".into();
        assert!(write_dashboard_page(&page).is_err());
        assert!(remove_dashboard_page(&gone.join(&page.filename)).is_err());
        assert!(!gone.exists());
    }

    #[cfg(windows)]
    #[test]
    fn live_copy_waits_for_a_file_held_briefly() {
        use std::os::windows::fs::OpenOptionsExt;
        let (_dir, target) = live_target("live-held");
        let path = write_live_copy(PLAIN_DATA, &target).unwrap();
        let held = OpenOptions::new().read(true).share_mode(1).open(&path).unwrap();
        let release = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(400));
            drop(held);
        });
        let newer = format!("{PLAIN_DATA}AAAA");
        write_live_copy(&newer, &target).unwrap();
        release.join().unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), newer);
    }

    #[cfg(windows)]
    #[test]
    fn file_locked_by_another_program_is_an_error() {
        use std::os::windows::fs::OpenOptionsExt;
        let path = vault_path("locked");
        write_dump_file(&path, "good").unwrap();
        let lock = OpenOptions::new().read(true).share_mode(0).open(&path).unwrap();
        assert!(read_dump_file(&path).is_err());
        assert!(write_dump_file(&path, "next").is_err());
        drop(lock);
        assert_eq!(read_dump_file(&path), Ok(Some("good".into())));
    }
}
