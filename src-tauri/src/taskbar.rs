//! The icon on the Windows taskbar: its image, the timer dot and the flashing.

#[cfg(windows)]
use tauri::{image::Image, WebviewWindow};
use tauri::AppHandle;

/// Red dot while the timer runs, orange while it is paused, nothing otherwise.
/// It has to be a native overlay: when the app is pinned the taskbar shows the
/// shortcut's icon, so a dot drawn in the window's icon is never seen.
#[cfg(windows)]
#[tauri::command]
pub fn set_timer_taskbar_overlay(app: AppHandle, state: &str) -> Result<(), String> {
    let Some(window) = crate::window::main_window(&app) else {
        return Ok(());
    };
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
    let dot = match state {
        "running" => Some(dot!("recording")),
        "paused" => Some(dot!("paused")),
        _ => None,
    };
    dot.map(Image::from_bytes)
        .transpose()
        .and_then(|icon| window.set_overlay_icon(icon))
        .map_err(|e| format!("timer dot: {e}"))
}

#[cfg(not(windows))]
#[tauri::command]
pub fn set_timer_taskbar_overlay(_app: AppHandle, _state: &str) {}

/// Flash the taskbar button, without a notification.
#[tauri::command]
pub fn flash_taskbar_icon(app: AppHandle, times: u32) -> Result<(), String> {
    #[cfg(windows)]
    if let Some(window) = crate::window::main_window(&app) {
        flash(&window, times)?;
    }
    #[cfg(not(windows))]
    let _ = (app, times);
    Ok(())
}

#[cfg(windows)]
fn flash(window: &WebviewWindow, count: u32) -> Result<(), String> {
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

/// Set both window icons, once at startup. Tauri only sets the small one, while
/// the taskbar asks for the big one first.
#[cfg(windows)]
pub fn set_window_icons(window: &WebviewWindow) -> Result<(), String> {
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
