//! The desktop side of TWICE: what a web page cannot do by itself. The page calls
//! the functions marked `#[tauri::command]`, listed in `run`, by name (see
//! `src/lib/desktop.ts`). Each module covers one area.

mod attachments;
mod auto_lock;
mod backups;
mod dashboard;
mod documents;
mod files;
mod live_copy;
mod log;
mod login;
mod taskbar;
mod vault;
mod window;

use std::sync::{Mutex, MutexGuard};

use tauri::{App, Manager, RunEvent, WindowEvent};

/// Take a lock, even if something failed while it was held.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(auto_lock::AutoLockState::default())
        .manage(dashboard::DashboardState::default())
        .manage(live_copy::LiveCopyState::default())
        .manage(window::CloseState::default())
        .invoke_handler(tauri::generate_handler![
            attachments::save_attachment,
            attachments::load_attachment,
            attachments::missing_attachments,
            attachments::remove_attachments,
            auto_lock::set_auto_lock,
            backups::save_export_file,
            backups::save_export_bytes,
            backups::save_vault_export,
            backups::save_backup_file,
            backups::vault_backups,
            dashboard::queue_dashboard,
            dashboard::read_dashboard_folder,
            dashboard::write_dashboard_page,
            dashboard::write_dashboard,
            dashboard::remove_dashboard,
            documents::reveal_path,
            documents::open_url,
            documents::open_vault_document,
            documents::clear_opened_documents,
            files::get_data_dir,
            files::folder_state,
            files::create_folder,
            live_copy::save_live_copy,
            live_copy::queue_live_copy,
            live_copy::cancel_live_copy,
            log::get_log_path,
            log::append_log,
            login::set_open_at_login,
            taskbar::set_timer_taskbar_overlay,
            taskbar::flash_taskbar_icon,
            vault::load_db_dump,
            vault::save_db_dump,
            vault::delete_db_dump,
            window::set_close_behavior,
            window::clear_close_ask,
            window::hide_main_window,
            window::quit_app,
        ])
        .setup(|app| Ok(start(app)?))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                window::on_close(window.app_handle());
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                live_copy::finish(app);
                dashboard::finish(app);
                documents::remove_opened(app);
                log::write(app, "INFO", "Exited");
            }
        });
}

fn start(app: &mut App) -> tauri::Result<()> {
    let app = app.handle();
    log::record_panics(app.clone());
    log::write(app, "INFO", concat!("TWICE ", env!("CARGO_PKG_VERSION"), " starting"));
    window::add_tray_icon(app)?;
    #[cfg(windows)]
    {
        if let Some(Err(e)) = window::main_window(app).map(|w| taskbar::set_window_icons(&w)) {
            log::write(app, "WARN", &format!("taskbar icon: {e}"));
        }
        auto_lock::watch(app.clone());
    }
    // Left behind by a crash.
    documents::remove_opened(app);
    documents::watch_opened(app.clone());
    Ok(())
}
