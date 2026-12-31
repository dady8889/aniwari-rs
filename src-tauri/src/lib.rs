use crate::{
    state::{AppState, MetadataLock},
    stream::StreamServer,
};
use log::info;
use tauri::{Manager, async_runtime};
use tokio::sync::Mutex;

mod commands;
mod error;
mod logging;
mod player;
mod session_torrent;
mod shutdown;
mod state;
mod stream;
mod utils;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logging::log_panics();

    tauri::Builder::default()
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api: _, .. } => {
                // secondary windows (e.g. the MAL login window) must not tear
                // down the torrent session
                if window.label() != "main" {
                    return;
                }

                info!("run: closing");
                async_runtime::block_on(shutdown::close_session(window.app_handle()));
            }
            _ => {}
        })
        .setup(|app| {
            info!("run: started version {}", app.package_info().version);
            app.manage(Mutex::new(AppState::default()));
            app.manage(MetadataLock::default());
            app.manage(StreamServer::default());
            Ok(())
        })
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(logging::plugin(logging::log_dir()))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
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
            commands::stream_anime::stream_anime,
            commands::open_anime_folder::has_anime_folder,
            commands::open_anime_folder::open_anime_folder,
            commands::open_log_folder::open_log_folder,
            commands::pause_torrent::pause_torrent,
            commands::resume_torrent::resume_torrent,
            commands::check_episode_files::check_episode_files,
            commands::set_file_priority::set_file_priority,
            commands::set_session_paused::set_session_paused,
            commands::cache_image::cache_image,
            commands::close_session::close_session,
            commands::restart_app::restart_app,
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
