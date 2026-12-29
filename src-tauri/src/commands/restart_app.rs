use log::info;
use tauri::{AppHandle, Runtime};

/// Starts the app again, e.g. when an update could not be installed after the
/// torrent session was already closed for it.
#[tauri::command(rename_all = "snake_case")]
pub async fn restart_app<R: Runtime>(app: AppHandle<R>) {
    info!("restart_app: restarting");
    app.request_restart();
}
