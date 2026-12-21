//! Linux desktop integration: opening files, start at login, tray detection.

use gio::prelude::*;
use std::ffi::{OsStr, OsString};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const AUTOSTART_FILE: &str = "it.dogs.twice.desktop";

/// Call first in `run`, while the process has a single thread.
pub fn prepare_environment() {
    // WebKit's DMA-BUF renderer leaves the window blank with some graphics
    // drivers, virtual machines included. A value set by the user wins.
    const DMABUF: &str = "WEBKIT_DISABLE_DMABUF_RENDERER";
    if std::env::var_os(DMABUF).is_none() {
        std::env::set_var(DMABUF, "1");
    }
}

/// Open a file, folder or URL with the desktop's default application.
pub fn open(target: impl AsRef<OsStr>) -> std::io::Result<()> {
    let mut cmd = Command::new("xdg-open");
    cmd.arg(target);
    if let Some(app_dir) = std::env::var_os("APPDIR") {
        for (name, value) in std::env::vars_os() {
            match without_app_dir(&name, &value, Path::new(&app_dir)) {
                Some(kept) if kept == value => {}
                Some(kept) => {
                    cmd.env(&name, kept);
                }
                None => {
                    cmd.env_remove(&name);
                }
            }
        }
    }
    let mut child = cmd.spawn()?;
    // Collect the exit status, or the process stays around as a zombie.
    std::thread::spawn(move || child.wait());
    Ok(())
}

/// The AppImage points variables such as `LD_LIBRARY_PATH` at its own libraries,
/// which can crash the browser or file manager it opens. Returns the value to
/// pass on, or `None` to unset the variable.
fn without_app_dir(name: &OsStr, value: &OsStr, app_dir: &Path) -> Option<OsString> {
    const APPIMAGE_ONLY: [&str; 6] = [
        "APPDIR",
        "APPIMAGE",
        "ARGV0",
        "OWD",
        "GTK_THEME",
        "WEBKIT_DISABLE_DMABUF_RENDERER",
    ];
    if APPIMAGE_ONLY.iter().any(|n| name == *n) {
        return None;
    }
    let entries: Vec<PathBuf> = std::env::split_paths(value).collect();
    let kept: Vec<&PathBuf> = entries.iter().filter(|p| !p.starts_with(app_dir)).collect();
    if kept.len() == entries.len() {
        return Some(value.to_os_string());
    }
    if kept.iter().all(|p| p.as_os_str().is_empty()) {
        return None;
    }
    std::env::join_paths(kept).ok()
}

/// True when something on the desktop shows tray icons. Some desktops, such as
/// GNOME without the AppIndicator extension, do not.
pub fn has_tray() -> bool {
    let Ok(bus) = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE) else {
        return false;
    };
    bus.call_sync(
        Some("org.kde.StatusNotifierWatcher"),
        "/StatusNotifierWatcher",
        "org.freedesktop.DBus.Properties",
        "Get",
        Some(
            &(
                "org.kde.StatusNotifierWatcher",
                "IsStatusNotifierHostRegistered",
            )
                .to_variant(),
        ),
        None,
        gio::DBusCallFlags::NO_AUTO_START,
        1000,
        gio::Cancellable::NONE,
    )
    .ok()
    .and_then(|reply| reply.child_value(0).as_variant())
    .and_then(|value| value.get::<bool>())
    .unwrap_or(false)
}

/// Start TWICE when this user signs in, with an XDG autostart entry.
pub fn set_open_at_login(enable: bool) -> Result<(), String> {
    let dir = gio::glib::user_config_dir().join("autostart");
    let path = dir.join(AUTOSTART_FILE);
    if !enable {
        return match fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                Err(format!("disable open-at-login: {e}"))
            }
            _ => Ok(()),
        };
    }
    // Inside an AppImage the executable is in a temporary mount: start the file.
    let program = match std::env::var_os("APPIMAGE") {
        Some(file) => PathBuf::from(file),
        None => std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?,
    };
    fs::create_dir_all(&dir).map_err(|e| format!("create autostart dir: {e}"))?;
    fs::write(&path, autostart_entry(&program.to_string_lossy()))
        .map_err(|e| format!("enable open-at-login: {e}"))
}

fn autostart_entry(program: &str) -> String {
    // Quoted argument of `Exec`, then escaped again as a desktop entry string.
    let mut quoted = String::new();
    for c in program.chars() {
        match c {
            '"' | '`' | '$' | '\\' => quoted.extend(['\\', c]),
            '%' => quoted.push_str("%%"),
            _ => quoted.push(c),
        }
    }
    let exec = quoted.replace('\\', r"\\");
    format!("[Desktop Entry]\nType=Application\nName=TWICE\nExec=\"{exec}\"\nTerminal=false\n")
}

/// `~` and `~/folder`, as people write their home folder on Linux.
pub fn expand_home(path: &str) -> PathBuf {
    match path.strip_prefix('~') {
        Some(rest) if rest.is_empty() || rest.starts_with('/') => {
            gio::glib::home_dir().join(rest.trim_start_matches('/'))
        }
        _ => PathBuf::from(path),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn clean(name: &str, value: &str) -> Option<String> {
        without_app_dir(
            name.as_ref(),
            value.as_ref(),
            Path::new("/tmp/.mount_TWICE"),
        )
        .map(|v| v.into_string().unwrap())
    }

    #[test]
    fn opened_apps_do_not_get_the_appimage_libraries() {
        assert_eq!(clean("LD_LIBRARY_PATH", "/tmp/.mount_TWICE/usr/lib"), None);
        assert_eq!(clean("LD_LIBRARY_PATH", "/tmp/.mount_TWICE/usr/lib:"), None);
        assert_eq!(
            clean("XDG_DATA_DIRS", "/tmp/.mount_TWICE/usr/share:/usr/share"),
            Some("/usr/share".into())
        );
        assert_eq!(clean("APPIMAGE", "/home/me/TWICE.AppImage"), None);
        assert_eq!(clean("LANG", "it_IT.UTF-8"), Some("it_IT.UTF-8".into()));
    }

    #[test]
    fn autostart_entry_escapes_the_path() {
        assert!(autostart_entry("/home/me/My Apps/TWICE.AppImage")
            .contains("\nExec=\"/home/me/My Apps/TWICE.AppImage\"\n"));
        assert!(autostart_entry("/a$b/100%").contains("\nExec=\"/a\\\\$b/100%%\"\n"));
    }

    #[test]
    fn home_is_expanded() {
        assert_eq!(
            expand_home("~/Backup"),
            gio::glib::home_dir().join("Backup")
        );
        assert_eq!(expand_home("/srv/~x"), PathBuf::from("/srv/~x"));
        assert_eq!(expand_home("~other/x"), PathBuf::from("~other/x"));
    }
}
