use crate::state::AppState;
use log::trace;
use tauri::Manager;
use tokio::sync::Mutex;

mod commands;
mod error;
mod state;
mod utils;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api: _, .. } => {
                // secondary windows (e.g. the MAL login window) must not tear
                // down the torrent session
                if window.label() != "main" {
                    return;
                }

                let app_handle = window.app_handle();

                // we need to manually cancel all running background threads
                // because we have implemented this mechanism using resources
                // we can get all the handles to them and cancel them.
                // for some reason, the impl for "close" function doesn't work

                for webview in window.webviews() {
                    let resources = webview.resources_table();
                    let names = resources
                        .names()
                        .filter(|x| {
                            x.1.contains(std::any::type_name::<
                                commands::get_torrent_info::TorrentInfoOperation,
                            >())
                        })
                        .collect::<Vec<_>>();
                    for (id, name) in names {
                        trace!("run: clearing id={}, name={}", id, name);
                        if let Ok(res) =
                            resources.get::<commands::get_torrent_info::TorrentInfoOperation>(id)
                        {
                            _ = res.sender.send(());
                        }
                    }
                }
                let state = app_handle
                    .try_state::<Mutex<AppState>>()
                    .expect("Failed to get app state.");
                let mut state = state.blocking_lock();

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
            commands::cancel_download::cancel_download,
            commands::remove_torrent_data::remove_torrent_data,
            commands::init_session::init_session,
            commands::open_anime::open_anime,
            commands::open_anime_folder::has_anime_folder,
            commands::open_anime_folder::open_anime_folder,
            commands::pause_torrent::pause_torrent,
            commands::resume_torrent::resume_torrent,
            commands::check_episode_files::check_episode_files,
            commands::set_file_priority::set_file_priority,
            commands::set_session_paused::set_session_paused,
            commands::cache_image::cache_image,
            commands::mal::mal_login,
            commands::mal::mal_logout,
            commands::mal::mal_refresh_session,
            commands::mal::mal_get_anime_list,
            commands::mal::mal_get_anime_entry,
            commands::mal::mal_set_finish_date,
            commands::mal::mal_add_anime,
            commands::mal::mal_edit_anime,
            commands::mal::mal_delete_anime,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running tauri application.");
}
