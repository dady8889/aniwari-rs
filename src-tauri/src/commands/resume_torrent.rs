use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState};

#[tauri::command(rename_all = "snake_case")]
pub async fn resume_torrent(
    state: State<'_, Mutex<AppState>>,
    info_hash: String,
) -> Result<(), AniwariError> {
    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    let torrent_handle = session.get_torrent_handle(&info_hash);
    if !torrent_handle.is_valid() {
        return Err(AniwariError::new("Cannot resume torrent, handle not found."));
    }

    torrent_handle.resume();

    trace!("resume_torrent: resumed torrent={}", &info_hash);

    Ok(())
}
