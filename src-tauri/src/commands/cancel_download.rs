use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState};

#[tauri::command(rename_all = "snake_case")]
pub async fn cancel_download(
    state: State<'_, Mutex<AppState>>,
    info_hash: String,
    delete_files: bool,
) -> Result<(), AniwariError> {
    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    session.remove_torrent(&info_hash, delete_files);

    trace!(
        "cancel_download: cancelled torrent={}, delete_files={}",
        &info_hash, delete_files
    );

    Ok(())
}
