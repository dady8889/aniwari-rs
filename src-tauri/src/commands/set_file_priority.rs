use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState};

/// The highest priority known to libtorrent; 0 means the file is skipped.
const TOP_PRIORITY: u8 = 7;

/// Changes how soon a file of a torrent is downloaded, or whether it is
/// downloaded at all. libtorrent applies it asynchronously, so the reported
/// status may show the previous priority for a moment.
#[tauri::command(rename_all = "snake_case")]
pub async fn set_file_priority(
    state: State<'_, Mutex<AppState>>,
    info_hash: String,
    file_index: usize,
    priority: u8,
) -> Result<(), AniwariError> {
    if priority > TOP_PRIORITY {
        return Err(AniwariError::new("Invalid file priority."));
    }

    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    let torrent_handle = session.get_torrent_handle(&info_hash);
    if !torrent_handle.is_valid() {
        return Err(AniwariError::new(
            "Cannot set file priority, torrent not found.",
        ));
    }

    // also covers a torrent without metadata, which has no files yet
    if file_index >= torrent_handle.get_file_priorities().len() {
        return Err(AniwariError::new(
            "Cannot set file priority, file not found.",
        ));
    }

    torrent_handle.set_file_priority(file_index as i32, priority);

    trace!(
        "set_file_priority: torrent={}, file={}, priority={}",
        &info_hash, file_index, priority
    );

    Ok(())
}
