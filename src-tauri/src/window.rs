//! The main window: showing, hiding, closing, and the icon near the clock.

use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::lock;

/// What the close button of the window does.
#[derive(Clone, Copy, Default, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CloseBehavior {
    /// First time: the page asks.
    #[default]
    Ask,
    /// The app stays open near the clock.
    Background,
    Quit,
}

#[derive(Default)]
pub struct CloseState {
    behavior: Mutex<CloseBehavior>,
    /// The page is asking: more clicks on the button change nothing.
    asking: AtomicBool,
}

pub fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

/// Send an event to the page. `closeToTray.ts` and `VaultLock.tsx` listen.
pub fn tell_page(app: &AppHandle, event: &str) {
    if let Some(window) = main_window(app) {
        let _ = window.eval(format!("window.dispatchEvent(new CustomEvent('{event}'))"));
    }
}

fn show(app: &AppHandle) {
    if let Some(window) = main_window(app) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn hide(app: &AppHandle) {
    if let Some(window) = main_window(app) {
        let _ = window.hide();
    }
}

/// Let the page save the latest changes: it answers with `quit_app`. Quit anyway
/// when it does not, for example because it never loaded.
fn request_quit(app: &AppHandle) {
    tell_page(app, "twice-quit-requested");
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(10));
        app.exit(0);
    });
}

/// The close button was pressed; the window itself never closes.
pub fn on_close(app: &AppHandle) {
    let state = app.state::<CloseState>();
    let behavior = *lock(&state.behavior);
    match behavior {
        CloseBehavior::Quit => request_quit(app),
        CloseBehavior::Background => hide(app),
        CloseBehavior::Ask => {
            if !state.asking.swap(true, Relaxed) {
                tell_page(app, "twice-close-requested");
            }
        }
    }
}

#[tauri::command]
pub fn set_close_behavior(app: AppHandle, mode: CloseBehavior) {
    *lock(&app.state::<CloseState>().behavior) = mode;
    clear_close_ask(app);
}

/// The question about closing is no longer on screen.
#[tauri::command]
pub fn clear_close_ask(app: AppHandle) {
    app.state::<CloseState>().asking.store(false, Relaxed);
}

#[tauri::command]
pub fn hide_main_window(app: AppHandle) {
    hide(&app);
    clear_close_ask(app);
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// The icon near the clock.
pub fn add_tray_icon(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "show", "Open TWICE", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::with_id("main-tray")
        .tooltip("TWICE")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show(app),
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
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}
