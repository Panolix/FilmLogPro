use std::sync::{Mutex, MutexGuard};
use tauri::{Emitter, Manager};

mod backup;
mod bundle;
mod sidecar;
mod trash;
mod vault;

use vault::VaultState;

const EXIT_IDLE: u8 = 0;
const EXIT_FLUSHING: u8 = 1;
const EXIT_DECIDING: u8 = 2;
const EXIT_ALLOWED: u8 = 3;

#[derive(Debug, PartialEq, Eq)]
enum ExitDecision {
    Start(u64),
    Allow,
    Block,
}

struct ExitState {
    phase: u8,
    generation: u64,
}

struct ExitGate {
    state: Mutex<ExitState>,
}

impl ExitGate {
    const fn new() -> Self {
        Self {
            state: Mutex::new(ExitState {
                phase: EXIT_IDLE,
                generation: 0,
            }),
        }
    }

    fn lock(&self) -> MutexGuard<'_, ExitState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn begin(&self) -> ExitDecision {
        let mut state = self.lock();
        match state.phase {
            EXIT_IDLE => {
                state.generation = state.generation.wrapping_add(1);
                state.phase = EXIT_FLUSHING;
                ExitDecision::Start(state.generation)
            }
            // finish_exit / force-exit already allowed the exit.
            EXIT_ALLOWED => ExitDecision::Allow,
            // A flush or the unsaved-changes prompt is already in progress.
            _ => ExitDecision::Block,
        }
    }

    fn abort(&self) -> bool {
        let mut state = self.lock();
        if state.phase == EXIT_FLUSHING {
            state.phase = EXIT_DECIDING;
            true
        } else {
            false
        }
    }

    fn cancel(&self) -> bool {
        let mut state = self.lock();
        if state.phase == EXIT_DECIDING {
            state.phase = EXIT_IDLE;
            true
        } else {
            false
        }
    }

    fn finish(&self) -> bool {
        let mut state = self.lock();
        if state.phase == EXIT_FLUSHING || state.phase == EXIT_DECIDING {
            state.phase = EXIT_ALLOWED;
            true
        } else {
            false
        }
    }

    fn force_timeout(&self, generation: u64) -> bool {
        let mut state = self.lock();
        // A stale safety timer must never force-exit a newer quit attempt or a
        // prompt the user is still answering.
        if state.generation != generation || state.phase != EXIT_FLUSHING {
            return false;
        }
        state.phase = EXIT_ALLOWED;
        true
    }
}

static EXIT_GATE: ExitGate = ExitGate::new();

#[tauri::command]
fn finish_exit(app: tauri::AppHandle) {
    if EXIT_GATE.finish() {
        app.exit(0);
    }
}

/// Called by the webview when a flush before exit failed and the unsaved
/// changes prompt is shown. Blocks duplicate quit requests until the user
/// answers.
#[tauri::command]
fn abort_exit() {
    EXIT_GATE.abort();
}

/// Called when the user chooses to keep editing after a failed exit flush.
#[tauri::command]
fn cancel_exit() {
    EXIT_GATE.cancel();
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
            finish_exit,
            abort_exit,
            cancel_exit
        ])
        .build(tauri::generate_context!())
        .expect("error while building FilmLogPro")
        .run(|app_handle, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app_handle.webview_windows().is_empty() {
                    return;
                }
                match EXIT_GATE.begin() {
                    ExitDecision::Start(generation) => {
                        api.prevent_exit();
                        let _ = app_handle.emit("filmlogpro://flush-before-exit", ());
                        let app = app_handle.clone();
                        std::thread::spawn(move || {
                            // Give the webview time to flush queued writes and call
                            // finish_exit; this is only a safety net for a hung UI.
                            std::thread::sleep(std::time::Duration::from_millis(5000));
                            if EXIT_GATE.force_timeout(generation) {
                                app.exit(0);
                            }
                        });
                    }
                    ExitDecision::Allow => {}
                    ExitDecision::Block => {
                        api.prevent_exit();
                    }
                }
            }
        });
}

#[cfg(test)]
mod exit_gate_tests {
    use super::{ExitDecision, ExitGate};

    #[test]
    fn blocks_duplicates_and_stale_safety_timers() {
        let gate = ExitGate::new();
        assert_eq!(gate.begin(), ExitDecision::Start(1));
        assert_eq!(gate.begin(), ExitDecision::Block);

        // Flush failed: the user is now deciding; duplicate quits stay blocked.
        assert!(gate.abort());
        assert_eq!(gate.begin(), ExitDecision::Block);
        // A stale timer from attempt 1 cannot force-exit over the prompt.
        assert!(!gate.force_timeout(1));

        // "Keep editing" cancels the attempt; the next quit starts a new one.
        assert!(gate.cancel());
        assert_eq!(gate.begin(), ExitDecision::Start(2));
        // The stale timer from attempt 1 still cannot exit attempt 2.
        assert!(!gate.force_timeout(1));
        assert!(gate.force_timeout(2));
        assert_eq!(gate.begin(), ExitDecision::Allow);
    }

    #[test]
    fn safety_timer_still_exits_during_flush() {
        let gate = ExitGate::new();
        assert_eq!(gate.begin(), ExitDecision::Start(1));
        // Still flushing: a hung flush is force-exited by the safety net.
        assert!(gate.force_timeout(1));
        assert_eq!(gate.begin(), ExitDecision::Allow);
    }

    #[test]
    fn finish_does_not_override_cancelled_attempt() {
        let gate = ExitGate::new();
        assert_eq!(gate.begin(), ExitDecision::Start(1));
        assert!(gate.abort());
        assert!(gate.cancel());
        assert!(!gate.finish());
        assert_eq!(gate.begin(), ExitDecision::Start(2));
    }

    #[test]
    fn finish_only_exits_active_attempts() {
        let gate = ExitGate::new();
        assert!(!gate.finish());
        assert_eq!(gate.begin(), ExitDecision::Start(1));
        assert!(gate.finish());
        assert!(!gate.finish());
        assert_eq!(gate.begin(), ExitDecision::Allow);
    }

    #[test]
    fn abort_requires_an_active_flush() {
        let gate = ExitGate::new();
        assert!(!gate.abort());
        assert!(!gate.cancel());
        assert_eq!(gate.begin(), ExitDecision::Start(1));
        assert!(gate.abort());
        assert!(gate.cancel());
        assert_eq!(gate.begin(), ExitDecision::Start(2));
    }
}
