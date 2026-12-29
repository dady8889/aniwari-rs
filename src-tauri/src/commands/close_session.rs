use tauri::{AppHandle, Runtime};

use crate::{error::AniwariError, shutdown};

/// Saves and closes the torrent session, for when the app is about to be
/// replaced by an update. Closing the window does the same on its own.
#[tauri::command(rename_all = "snake_case")]
pub async fn close_session<R: Runtime>(app: AppHandle<R>) -> Result<(), AniwariError> {
    shutdown::close_session(&app).await;
    Ok(())
}
