//! Asks the page to lock the vault when Windows is locked or nobody uses the PC.

use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::Relaxed};

use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct AutoLockState {
    on_windows_lock: AtomicBool,
    /// 0 = never.
    idle_minutes: AtomicU32,
}

#[tauri::command]
pub fn set_auto_lock(app: AppHandle, on_windows_lock: bool, idle_minutes: u32) {
    let state = app.state::<AutoLockState>();
    state.on_windows_lock.store(on_windows_lock, Relaxed);
    state.idle_minutes.store(idle_minutes, Relaxed);
}

/// Asks once when the session gets locked, and once when the idle time is
/// reached, not again until the PC is used.
#[cfg(any(windows, test))]
#[derive(Default)]
struct LockWatch {
    was_locked: bool,
    was_idle: bool,
}

#[cfg(any(windows, test))]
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
pub fn watch(app: AppHandle) {
    use std::{thread, time::Duration};

    thread::spawn(move || {
        let mut watch = LockWatch::default();
        loop {
            thread::sleep(Duration::from_secs(2));
            let state = app.state::<AutoLockState>();
            if watch.step(
                state.on_windows_lock.load(Relaxed),
                state.idle_minutes.load(Relaxed),
                session::is_locked().unwrap_or(false),
                session::idle_seconds(),
            ) {
                crate::window::tell_page(&app, "twice-lock-requested");
            }
        }
    });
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

#[cfg(test)]
mod tests {
    use super::*;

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
}
