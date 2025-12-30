use std::sync::Mutex;

use crate::state::AppState;
use tauri::Manager;

mod commands;
mod error;
mod state;
mod utils;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api: _, .. } => {
                let app_handle = window.app_handle();
                let state = app_handle
                    .try_state::<Mutex<AppState>>()
                    .expect("Failed to get app state.");
                let mut state = state
                    .lock()
                    .expect("Failed to lock app state during shutdown.");

                // this will effectively drop the torrent session because of the Drop trait
                *state = AppState::default();
            }
            _ => {}
        })
        .setup(|app| {
            app.manage(Mutex::new(AppState::default()));
            Ok(())
        })
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::Stdout,
                )])
                .level(if cfg!(debug_assertions) {
                    log::LevelFilter::Trace
                } else {
                    log::LevelFilter::Error
                })
                .build(),
        )
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::get_torrent_info::init_get_torrent_info,
            commands::get_torrent_info::execute_get_torrent_info,
            commands::get_torrent_info::cancel_get_torrent_info,
            commands::get_video_folder::get_video_folder,
            commands::begin_download::begin_download,
            commands::init_session::init_session
        ])
        .run(tauri::generate_context!())
        .expect("Error while running tauri application.");
}
