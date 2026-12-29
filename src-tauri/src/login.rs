//! Opens the app when the Windows user signs in (the `Run` key of the registry).

#[cfg(windows)]
const OPEN_AT_LOGIN_VALUE: &str = "TWICE";

#[cfg(windows)]
fn reg(args: &[&str]) -> Result<std::process::Output, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("reg")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("reg: {e}"))
}

#[cfg(windows)]
#[tauri::command]
pub fn set_open_at_login(enable: bool) -> Result<(), String> {
    const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    if !enable {
        // It fails when the value is missing: already off.
        let _ = reg(&["delete", RUN_KEY, "/v", OPEN_AT_LOGIN_VALUE, "/f"]);
        return Ok(());
    }
    let exe = std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?;
    let command = format!("\"{}\"", exe.to_string_lossy().trim_start_matches(r"\\?\"));
    let added = reg(&[
        "add", RUN_KEY, "/v", OPEN_AT_LOGIN_VALUE, "/t", "REG_SZ", "/d", &command, "/f",
    ])?;
    if added.status.success() {
        Ok(())
    } else {
        Err(format!("open at login: {}", String::from_utf8_lossy(&added.stderr).trim()))
    }
}

#[cfg(not(windows))]
#[tauri::command]
pub fn set_open_at_login(_enable: bool) {}
