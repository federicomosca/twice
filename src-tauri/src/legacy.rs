//! Brings over the data of the versions called MTCO.

use std::path::{Path, PathBuf};
use std::{fs, io};

use crate::vault::{VAULTS_FOLDER, VAULT_FILE};

const OLD: &str = "com.federicomosca.mtco";
const NEW: &str = "it.dogs.twice";

/// Before the window opens, or it would start with empty folders.
pub fn bring_over() {
    copy_old_folders();
    rename_vault_files();
}

/// Copy a folder tree. `strict` stops at the first error; otherwise files that
/// cannot be copied (e.g. locked by a running app) are skipped.
fn copy_dir_all(src: &Path, dst: &Path, strict: bool) -> io::Result<()> {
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
fn copy_old_folders() {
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
fn rename_vault_files() {
    let Some(base) = std::env::var_os("APPDATA").map(PathBuf::from) else {
        return;
    };
    let root = base.join(NEW);
    let mut dirs = vec![root.clone()];
    if let Ok(entries) = fs::read_dir(root.join(VAULTS_FOLDER)) {
        for entry in entries.flatten() {
            if entry.path().is_dir() {
                dirs.push(entry.path());
            }
        }
    }
    for dir in dirs {
        let old = dir.join("mtco.sqlite.v5.b64");
        let new = dir.join(VAULT_FILE);
        if old.is_file() && !new.exists() {
            let _ = fs::rename(&old, &new);
        }
    }
}
