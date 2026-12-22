use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};

mod backup;
mod bundle;
mod sidecar;
mod trash;
mod vault;

use vault::VaultState;

static EXIT_FLUSHED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn finish_exit(app: tauri::AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .manage(VaultState::default())
        .invoke_handler(tauri::generate_handler![
            vault::init_vault,
            vault::read_json,
            vault::write_json,
            vault::list_json,
            trash::trash_file,
            backup::backup_vault,
            sidecar::save_text_file,
            bundle::export_bundle,
            trash::list_trash,
            trash::restore_from_trash,
            trash::delete_permanent,
            trash::empty_trash,
            backup::list_backups,
            backup::restore_backup,
            sidecar::write_xmp_sidecars,
            bundle::import_bundle,
            vault::quarantine_file,
            finish_exit
        ])
        .build(tauri::generate_context!())
        .expect("error while building FilmLogPro")
        .run(|app_handle, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app_handle.webview_windows().is_empty() {
                    return;
                }
                if EXIT_FLUSHED.swap(true, Ordering::SeqCst) {
                    return;
                }
                api.prevent_exit();
                let _ = app_handle.emit("filmlogpro://flush-before-exit", ());
                let app = app_handle.clone();
                std::thread::spawn(move || {
                    // Give the webview time to flush queued writes and call
                    // finish_exit; this is only a safety net for a hung UI.
                    std::thread::sleep(std::time::Duration::from_millis(5000));
                    app.exit(0);
                });
            }
        });
}
