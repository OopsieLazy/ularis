//! # tabular-desktop
//!
//! Tauri 2 desktop shell. It embeds the shared React UI and a local SQLite
//! database inside `tabular-core`, so the app works fully offline and does not
//! need a browser tab or a running server.
//!
//! Milestone 0 (this skeleton) opens and migrates the database at startup.
//! Milestone 1 adds Tauri commands for tasks and the heatmap, and stores the
//! database connection in Tauri's managed state.

use std::fs;

use tabular_core::Database;
use tauri::Manager;

/// Build and run the desktop application.
///
/// Tauri calls this from `main.rs`. `#[cfg_attr(mobile, tauri::mobile_entry_point)]`
/// keeps the door open for native mobile targets later; it does nothing on
/// desktop builds.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Store data in the OS-specific per-app data folder, e.g.
            //   Windows: %APPDATA%\com.tabular.desktop\
            //   Linux:   ~/.local/share/com.tabular.desktop/
            // The identifier comes from `tauri.conf.json`.
            let data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&data_dir)?;

            // Opening the database migrates it. A failure here stops startup
            // with a clear error instead of leaving a half-working window.
            // The handle is dropped after setup for now; Milestone 1 keeps it
            // in app state and exposes commands against it.
            let db_path = data_dir.join("tabular.db");
            let _database = Database::open(&db_path)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tabular");
}
