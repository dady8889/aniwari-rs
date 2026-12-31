use log::info;
use tauri::State;
use tokio::sync::Mutex;

use crate::{
    error::AniwariError, session_torrent::remove_download, state::AppState, stream::StreamServer,
};

#[tauri::command(rename_all = "snake_case")]
pub async fn cancel_download(
    state: State<'_, Mutex<AppState>>,
    streams: State<'_, StreamServer>,
    info_hash: String,
    delete_files: bool,
) -> Result<(), AniwariError> {
    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    remove_download(session, &streams, &info_hash, delete_files);

    info!(
        "cancel_download: cancelled torrent={}, delete_files={}",
        &info_hash, delete_files
    );

    Ok(())
}
